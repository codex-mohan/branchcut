use crate::{CompiledQuery, Completion, Query, QueryError, SearchReport, Stats, Visitor};
use std::collections::HashSet;
use std::io;
use std::ops::ControlFlow;
use std::path::{Path, PathBuf};

/// Union of independently planned roots. Results are absolute native paths,
/// deduplicated lexically. Symlink aliases remain distinct paths.
#[derive(Clone, Debug)]
pub struct MultiRootQuery {
    plan: CompiledQuery,
    inputs: Vec<PathBuf>,
}

impl Query {
    pub fn compile_roots<I, P>(&self, roots: I) -> Result<MultiRootQuery, QueryError>
    where
        I: IntoIterator<Item = P>,
        P: AsRef<Path>,
    {
        MultiRootQuery::rebase(&self.compile()?, roots)
    }
}
impl MultiRootQuery {
    pub(crate) fn rebase<I, P>(plan: &CompiledQuery, roots: I) -> Result<Self, QueryError>
    where
        I: IntoIterator<Item = P>,
        P: AsRef<Path>,
    {
        let inputs = roots
            .into_iter()
            .map(|root| {
                std::path::absolute(plan.query().cwd.join(root))
                    .map_err(|error| QueryError(error.to_string()))
            })
            .collect::<Result<Vec<_>, _>>()?;
        if inputs.is_empty() {
            return Err(QueryError("at least one search root is required".into()));
        }
        let mut plan = plan.clone();
        // User-specified rule files belong to the original query directory.
        plan.ignore_files = plan
            .ignore_files
            .iter()
            .map(std::path::absolute)
            .collect::<io::Result<Vec<_>>>()
            .map_err(|error| QueryError(error.to_string()))?;
        Ok(Self { plan, inputs })
    }
    pub fn roots(&self) -> impl Iterator<Item = &Path> {
        self.inputs.iter().map(PathBuf::as_path)
    }
    pub fn visit<V: Visitor>(&self, visitor: &mut V) -> io::Result<SearchReport> {
        self.run(visitor, None, |_, _| {})
    }
    pub fn visit_parallel<V: Visitor>(
        &self,
        threads: usize,
        strict: bool,
        visitor: &mut V,
    ) -> io::Result<SearchReport> {
        if !(1..=64).contains(&threads) {
            return Err(io::Error::new(
                io::ErrorKind::InvalidInput,
                "threads must be between 1 and 64",
            ));
        }
        self.run(visitor, Some((threads, strict)), |_, _| {})
    }
    pub(crate) fn run<V: Visitor>(
        &self,
        visitor: &mut V,
        parallel: Option<(usize, bool)>,
        mut begin_root: impl FnMut(&mut V, &CompiledQuery),
    ) -> io::Result<SearchReport> {
        let mut seen = (self.inputs.len() > 1).then(HashSet::new);
        let mut stats = Stats::default();
        let mut completion = Completion::Complete;
        for input in &self.inputs {
            if self.plan.cancelled() {
                completion = Completion::Stopped;
                break;
            }
            stats.metadata_calls += 1;
            let plan = match self.plan.for_input(input.clone()) {
                Ok(plan) => plan,
                Err(error) => {
                    if parallel.is_some_and(|(_, strict)| strict) {
                        return Err(error);
                    }
                    visitor.error(input, &error)?;
                    stats.errors += 1;
                    completion = Completion::Incomplete;
                    continue;
                }
            };
            begin_root(visitor, &plan);
            let mut adapter = RootVisitor {
                root: &plan.query().cwd,
                visitor,
                seen: seen.as_mut(),
            };
            let report = match parallel {
                Some((threads, strict)) => plan.visit_parallel(threads, strict, &mut adapter)?,
                None => plan.visit(&mut adapter)?,
            };
            stats.merge(report.stats);
            if report.completion == Completion::Stopped {
                completion = Completion::Stopped;
                break;
            }
            if report.completion == Completion::Incomplete {
                completion = Completion::Incomplete;
            }
        }
        if let Some(seen) = seen {
            stats.matches = seen.len() as u64;
        }
        Ok(SearchReport { stats, completion })
    }
}
struct RootVisitor<'a, V> {
    root: &'a Path,
    visitor: &'a mut V,
    seen: Option<&'a mut HashSet<PathBuf>>,
}
impl<V: Visitor> Visitor for RootVisitor<'_, V> {
    fn matched(&mut self, relative: &Path) -> io::Result<ControlFlow<()>> {
        let absolute = self.root.join(relative);
        if self
            .seen
            .as_mut()
            .is_some_and(|seen| !seen.insert(absolute.clone()))
        {
            return Ok(ControlFlow::Continue(()));
        }
        self.visitor.matched(&absolute)
    }
    fn error(&mut self, path: &Path, error: &io::Error) -> io::Result<()> {
        self.visitor.error(path, error)
    }
}
