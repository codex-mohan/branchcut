#[cfg(feature = "regex")]
mod cli_regex;

fn main() -> std::process::ExitCode {
    #[cfg(feature = "regex")]
    return branchcut::cli::run_with_content_matcher(cli_regex::compile);

    #[cfg(not(feature = "regex"))]
    branchcut::cli::run()
}
