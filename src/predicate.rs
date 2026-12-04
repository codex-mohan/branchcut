//! Boolean entry filters. Evaluation short-circuits in source order.
use crate::{CompiledQuery, EntryType, QueryError, SizeFilter, Stats};
use std::{fs, io, path::Path, str::FromStr};

/// Filters may be nested. All and Any evaluate children from left to right.
/// An empty All is true and an empty Any is false.
#[derive(Clone, Debug)]
pub enum Predicate {
    All(Vec<Self>),
    Any(Vec<Self>),
    Not(Box<Self>),
    Type(EntryType),
    Extension(String),
    /// Glob matched against the final path component.
    Name(String),
    /// Glob matched against the path relative to the search root.
    Glob(String),
    Size(SizeFilter),
    Empty,
}

impl std::fmt::Display for Predicate {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::All(items) | Self::Any(items) => {
                let all = matches!(self, Self::All(_));
                if items.is_empty() {
                    return f.write_str(if all { "true" } else { "false" });
                }
                f.write_str("(")?;
                for (index, item) in items.iter().enumerate() {
                    if index > 0 {
                        f.write_str(if all { " and " } else { " or " })?;
                    }
                    write!(f, "{item}")?;
                }
                f.write_str(")")
            }
            Self::Not(p) => write!(f, "not {p}"),
            Self::Type(t) => write!(f, "type {t:?}"),
            Self::Name(s) => write!(f, "name {s:?}"),
            Self::Glob(s) => write!(f, "glob {s:?}"),
            Self::Extension(s) => write!(f, "ext {s:?}"),
            Self::Size(size) => write!(f, "size {size}"),
            Self::Empty => f.write_str("empty"),
        }
    }
}

impl Predicate {
    pub(crate) fn visit_globs(&self, visit: &mut impl FnMut(&str)) {
        match self {
            Self::Name(s) | Self::Glob(s) => visit(s),
            Self::All(xs) | Self::Any(xs) => xs.iter().for_each(|p| p.visit_globs(visit)),
            Self::Not(p) => p.visit_globs(visit),
            _ => {}
        }
    }
    pub(crate) fn reads_metadata(&self) -> bool {
        match self {
            Self::Empty | Self::Size(_) => true,
            Self::All(xs) | Self::Any(xs) => xs.iter().any(Self::reads_metadata),
            Self::Not(p) => p.reads_metadata(),
            _ => false,
        }
    }
    pub(crate) fn validate(&self, depth: usize) -> Result<(), QueryError> {
        if depth > 64 {
            return Err(QueryError("predicate nesting exceeds 64 levels".into()));
        }
        match self {
            Self::All(xs) | Self::Any(xs) => xs.iter().try_for_each(|p| p.validate(depth + 1)),
            Self::Not(p) => p.validate(depth + 1),
            Self::Extension(s) if s.trim_start_matches('.').is_empty() => {
                Err(QueryError("empty predicate extension".into()))
            }
            #[cfg(not(unix))]
            Self::Type(t)
                if !matches!(t, EntryType::File | EntryType::Dir | EntryType::Symlink) =>
            {
                Err(QueryError(
                    "special Unix entry types are unsupported on this platform".into(),
                ))
            }
            _ => Ok(()),
        }
    }

    pub(crate) fn matches(
        &self,
        plan: &CompiledQuery,
        path: &Path,
        kind: fs::FileType,
        size: &mut impl FnMut() -> io::Result<u64>,
        stats: &mut Stats,
    ) -> io::Result<bool> {
        Ok(match self {
            Self::All(xs) => {
                for p in xs {
                    if !p.matches(plan, path, kind, size, stats)? {
                        return Ok(false);
                    }
                }
                true
            }
            Self::Any(xs) => {
                for p in xs {
                    if p.matches(plan, path, kind, size, stats)? {
                        return Ok(true);
                    }
                }
                false
            }
            Self::Not(p) => !p.matches(plan, path, kind, size, stats)?,
            Self::Type(t) => t.matches_type(&kind),
            Self::Extension(ext) => plan.one_extension_matches(
                path.file_name().unwrap_or_default(),
                ext.trim_start_matches('.').as_bytes(),
            ),
            Self::Name(pattern) => plan.predicate_globs[pattern]
                .is_match(Path::new(path.file_name().unwrap_or_default())),
            Self::Glob(pattern) => {
                plan.predicate_globs[pattern].is_match(path.strip_prefix(&plan.cwd).unwrap_or(path))
            }
            Self::Size(filter) => kind.is_file() && filter.matches(size()?),
            Self::Empty if kind.is_dir() => directory_empty(path, stats)?,
            Self::Empty => kind.is_file() && size()? == 0,
        })
    }
}

pub(crate) fn directory_empty(path: &Path, stats: &mut Stats) -> io::Result<bool> {
    let mut entries = fs::read_dir(path)?;
    stats.dirs_opened += 1;
    match entries.next().transpose()? {
        None => Ok(true),
        Some(_) => {
            stats.entries_seen += 1;
            Ok(false)
        }
    }
}

impl FromStr for Predicate {
    type Err = QueryError;
    fn from_str(input: &str) -> Result<Self, QueryError> {
        let mut tokens = Vec::new();
        let mut text = input.trim_start();
        while !text.is_empty() {
            if text.starts_with(['\'', '"']) {
                let quote = text.chars().next().unwrap();
                let tail = &text[1..];
                let end = tail
                    .find(quote)
                    .ok_or_else(|| QueryError("unterminated quoted value in --where".into()))?;
                tokens.push(&text[..end + 2]);
                text = tail[end + 1..].trim_start();
                continue;
            }
            let len = if text.starts_with(['(', ')']) {
                1
            } else {
                text.find(|c: char| c.is_whitespace() || matches!(c, '(' | ')'))
                    .unwrap_or(text.len())
            };
            tokens.push(&text[..len]);
            text = text[len..].trim_start();
        }
        let mut parser = Parser(&tokens);
        let result = parser.or(0)?;
        if let Some(token) = parser.0.first() {
            return Err(QueryError(format!(
                "unexpected {token:?} in --where; expected 'and' or 'or'"
            )));
        }
        Ok(result)
    }
}

struct Parser<'a>(&'a [&'a str]);
impl Parser<'_> {
    fn take(&mut self, word: &str) -> bool {
        if self.0.first() == Some(&word) {
            self.0 = &self.0[1..];
            true
        } else {
            false
        }
    }
    fn or(&mut self, depth: usize) -> Result<Predicate, QueryError> {
        let first = self.and(depth)?;
        if !self.take("or") {
            return Ok(first);
        }
        let mut items = vec![first];
        loop {
            items.push(self.and(depth)?);
            if !self.take("or") {
                break;
            }
        }
        Ok(Predicate::Any(items))
    }
    fn and(&mut self, depth: usize) -> Result<Predicate, QueryError> {
        let first = self.atom(depth)?;
        if !self.take("and") {
            return Ok(first);
        }
        let mut items = vec![first];
        loop {
            items.push(self.atom(depth)?);
            if !self.take("and") {
                break;
            }
        }
        Ok(Predicate::All(items))
    }
    fn atom(&mut self, depth: usize) -> Result<Predicate, QueryError> {
        if depth > 64 {
            return Err(QueryError("predicate nesting exceeds 64 levels".into()));
        }
        if self.take("not") {
            return Ok(Predicate::Not(Box::new(self.atom(depth + 1)?)));
        }
        if self.take("(") {
            let expr = self.or(depth + 1)?;
            if !self.take(")") {
                return Err(QueryError("missing closing ')' in --where".into()));
            }
            return Ok(expr);
        }
        if self.take("empty") {
            return Ok(Predicate::Empty);
        }
        let Some((&key, rest)) = self.0.split_first() else {
            return Err(QueryError(
                "expected a predicate after --where or Boolean operator".into(),
            ));
        };
        if !matches!(key, "type" | "ext" | "size" | "name" | "glob") {
            return Err(QueryError(format!(
                "unexpected predicate {key:?}; expected type, ext, name, glob, size or empty"
            )));
        }
        let Some((&value, rest)) = rest.split_first() else {
            return Err(QueryError(format!("missing value for {key}")));
        };
        if matches!(value, "(" | ")") {
            return Err(QueryError(format!("missing value for {key}")));
        }
        let value = if value.starts_with(['\'', '"']) {
            &value[1..value.len() - 1]
        } else {
            value
        };
        self.0 = rest;
        match key {
            "name" => Ok(Predicate::Name(value.into())),
            "glob" => Ok(Predicate::Glob(value.into())),
            "type" => Ok(Predicate::Type(value.parse()?)),
            "size" => Ok(Predicate::Size(value.parse()?)),
            _ => Ok(Predicate::Extension(value.into())),
        }
    }
}
