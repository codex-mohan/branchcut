use branchcut_binding::{Plan, Stream};
use pyo3::{exceptions::PyValueError, prelude::*};
use std::path::PathBuf;

#[pyclass(name = "Query", module = "branchcut", frozen)]
struct PyQuery(Plan);

#[pymethods]
impl PyQuery {
    #[new]
    #[pyo3(signature = (*, globs=None, exclude=None, where_=None, hidden=false, ignore=false))]
    fn new(
        globs: Option<Vec<String>>,
        exclude: Option<Vec<String>>,
        where_: Option<String>,
        hidden: bool,
        ignore: bool,
    ) -> PyResult<Self> {
        Plan::new(
            globs.unwrap_or_default(),
            exclude.unwrap_or_default(),
            where_,
            hidden,
            ignore,
        )
        .map(Self)
        .map_err(|e| PyValueError::new_err(e.to_string()))
    }

    #[pyo3(signature = (cwd=None, *, threads=1))]
    fn search(&self, cwd: Option<PathBuf>, threads: u32) -> PyResult<Paths> {
        let root = cwd.unwrap_or_else(|| PathBuf::from("."));
        Ok(Paths(self.0.search(&root, threads)?))
    }
}

#[pyclass(module = "branchcut", frozen)]
struct Paths(Stream);

#[pymethods]
impl Paths {
    fn __iter__(slf: PyRef<'_, Self>) -> PyRef<'_, Self> {
        slf
    }
    fn __next__(&self, py: Python<'_>) -> PyResult<Option<PathBuf>> {
        Ok(py.detach(|| self.0.next())?)
    }
    fn close(&self, py: Python<'_>) {
        py.detach(|| self.0.close());
    }
    fn __enter__(slf: PyRef<'_, Self>) -> PyRef<'_, Self> {
        slf
    }
    fn __exit__(
        &self,
        py: Python<'_>,
        _ty: &Bound<'_, PyAny>,
        _value: &Bound<'_, PyAny>,
        _trace: &Bound<'_, PyAny>,
    ) {
        self.close(py);
    }
}

#[pymodule]
fn _native(module: &Bound<'_, PyModule>) -> PyResult<()> {
    module.add_class::<PyQuery>()?;
    module.add_class::<Paths>()
}
