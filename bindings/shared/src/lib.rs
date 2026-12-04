use branchcut::{CancellationToken, CompiledQuery, Query, QueryError};
use std::io;
use std::ops::ControlFlow;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, mpsc};
use std::thread;
use std::time::Duration;

pub struct Plan(CompiledQuery);

impl Plan {
    pub fn new(
        globs: Vec<String>,
        exclude: Vec<String>,
        predicate: Option<String>,
        hidden: bool,
        ignore: bool,
    ) -> Result<Self, QueryError> {
        let mut query = match predicate {
            Some(text) => Query::matching(text.parse()?),
            None => Query::default(),
        };
        query.patterns = globs;
        query.exclusions = exclude;
        query.hidden = hidden;
        query.ignore = ignore;
        query.compile().map(Self)
    }

    pub fn search(&self, cwd: &Path, threads: u32) -> io::Result<Stream> {
        if !(1..=64).contains(&threads) {
            return Err(io::Error::new(
                io::ErrorKind::InvalidInput,
                "threads must be between 1 and 64",
            ));
        }
        let cancel = CancellationToken::new();
        let plan = self
            .0
            .for_root(std::path::absolute(cwd)?)
            .map_err(io::Error::other)?
            .with_cancellation(cancel.clone());
        let (send, receive) = mpsc::sync_channel(64);
        thread::Builder::new()
            .name("branchcut-search".into())
            .spawn(move || {
                let run = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
                    plan.visit_parallel(threads as usize, true, &mut |path: &Path| {
                        Ok(if send.send(Ok(path.to_path_buf())).is_ok() {
                            ControlFlow::Continue(())
                        } else {
                            ControlFlow::Break(())
                        })
                    })
                }));
                let error = match run {
                    Ok(Ok(_)) => return,
                    Ok(Err(e)) => e,
                    Err(_) => io::Error::other("search worker panicked"),
                };
                let _ = send.send(Err(error));
            })?;
        Ok(Stream {
            cancel,
            receive: Mutex::new(Some(receive)),
        })
    }
}

pub struct Stream {
    cancel: CancellationToken,
    receive: Mutex<Option<mpsc::Receiver<io::Result<PathBuf>>>>,
}

impl Stream {
    pub fn next(&self) -> io::Result<Option<PathBuf>> {
        let guard = self.receive.lock().unwrap_or_else(|e| e.into_inner());
        let Some(rx) = guard.as_ref() else {
            return Ok(None);
        };
        while !self.cancel.is_cancelled() {
            match rx.recv_timeout(Duration::from_millis(20)) {
                Ok(item) if !self.cancel.is_cancelled() => return item.map(Some),
                Ok(_) | Err(mpsc::RecvTimeoutError::Disconnected) => break,
                Err(mpsc::RecvTimeoutError::Timeout) => {}
            }
        }
        Ok(None)
    }
    pub fn close(&self) {
        self.cancel.cancel();
        self.receive
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .take();
    }
}

impl Drop for Stream {
    fn drop(&mut self) {
        self.close();
    }
}
