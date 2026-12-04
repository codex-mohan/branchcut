use branchcut_binding::{Plan, Stream};
use napi::bindgen_prelude::{AsyncTask, Buffer, Either, Utf16String};
use napi::{Env, Error, Result, Status, Task};
use napi_derive::napi;
use std::path::{Path, PathBuf};
use std::sync::Arc;

#[napi(object)]
pub struct QueryOptions {
    pub globs: Option<Vec<String>>,
    pub exclude: Option<Vec<String>>,
    pub predicate: Option<String>,
    pub hidden: Option<bool>,
    pub ignore: Option<bool>,
}

#[napi]
pub struct NativeQuery(Plan);

#[napi]
impl NativeQuery {
    #[napi(constructor)]
    pub fn new(options: QueryOptions) -> Result<Self> {
        Plan::new(
            options.globs.unwrap_or_default(),
            options.exclude.unwrap_or_default(),
            options.predicate,
            options.hidden.unwrap_or_default(),
            options.ignore.unwrap_or_default(),
        )
        .map(Self)
        .map_err(|error| Error::new(Status::InvalidArg, error.to_string()))
    }

    #[napi]
    pub fn search(
        &self,
        cwd: Either<Utf16String, Buffer>,
        threads: f64,
        native_bytes: bool,
    ) -> Result<NativePaths> {
        if !(1.0..=64.0).contains(&threads) || threads.fract() != 0.0 {
            return Err(Error::new(
                Status::InvalidArg,
                "threads must be an integer from 1 to 64",
            ));
        }
        let root = decode_path(cwd)?;
        let stream = self.0.search(&root, threads as u32).map_err(Error::from)?;
        Ok(NativePaths {
            stream: Arc::new(stream),
            native_bytes,
        })
    }
}

#[napi]
pub struct NativePaths {
    stream: Arc<Stream>,
    native_bytes: bool,
}

#[napi]
impl NativePaths {
    #[napi]
    pub fn next(&self) -> AsyncTask<NextPath> {
        AsyncTask::new(NextPath {
            stream: self.stream.clone(),
            native_bytes: self.native_bytes,
        })
    }

    #[napi]
    pub fn close(&self) {
        self.stream.close();
    }
}

impl Drop for NativePaths {
    fn drop(&mut self) {
        self.stream.close();
    }
}

pub struct NextPath {
    stream: Arc<Stream>,
    native_bytes: bool,
}

impl Task for NextPath {
    type Output = Option<PathBuf>;
    type JsValue = Option<Either<Utf16String, Buffer>>;

    fn compute(&mut self) -> Result<Self::Output> {
        self.stream.next().map_err(Error::from)
    }

    fn resolve(&mut self, _: Env, path: Self::Output) -> Result<Self::JsValue> {
        path.map(|path| encode_path(&path, self.native_bytes))
            .transpose()
    }
}

fn decode_path(value: Either<Utf16String, Buffer>) -> Result<PathBuf> {
    #[cfg(windows)]
    {
        use std::os::windows::ffi::OsStringExt;
        let units: Vec<u16> = match value {
            Either::A(text) => text.to_vec(),
            Either::B(bytes) => {
                let (pairs, remainder) = bytes.as_chunks::<2>();
                if !remainder.is_empty() {
                    return Err(Error::new(
                        Status::InvalidArg,
                        "Windows path buffers must contain complete UTF-16LE code units",
                    ));
                }
                pairs.iter().copied().map(u16::from_le_bytes).collect()
            }
        };
        Ok(std::ffi::OsString::from_wide(&units).into())
    }
    #[cfg(unix)]
    {
        use std::os::unix::ffi::OsStringExt;
        match value {
            Either::A(text) => String::from_utf16(&text).map(PathBuf::from).map_err(|_| {
                Error::new(
                    Status::InvalidArg,
                    "path contains an unpaired surrogate; use a buffer for native bytes",
                )
            }),
            Either::B(bytes) => Ok(std::ffi::OsString::from_vec(bytes.to_vec()).into()),
        }
    }
}

fn encode_path(path: &Path, native_bytes: bool) -> Result<Either<Utf16String, Buffer>> {
    #[cfg(windows)]
    {
        use std::os::windows::ffi::OsStrExt;
        let units = path.as_os_str().encode_wide();
        Ok(if native_bytes {
            Either::B(units.flat_map(u16::to_le_bytes).collect::<Vec<_>>().into())
        } else {
            Either::A(units.collect::<Vec<_>>().into())
        })
    }
    #[cfg(unix)]
    {
        use std::os::unix::ffi::OsStrExt;
        if native_bytes {
            return Ok(Either::B(path.as_os_str().as_bytes().to_vec().into()));
        }
        path.to_str()
            .map(|text| Either::A(text.to_owned().into()))
            .ok_or_else(|| {
                Error::new(
                    Status::InvalidArg,
                    "filename is not valid UTF-8; use encoding: 'buffer'",
                )
            })
    }
}
