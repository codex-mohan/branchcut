use std::{path::Path, process::Command};

#[cfg(feature = "regex")]
#[test]
fn integration_selects_regex_only_when_requested() {
    let fixtures = Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/regex");
    for (regex, expected) in [
        (false, "sample.txt:3:8:prefix CODE=[0-9]+\n"),
        (true, "sample.txt:1:8:prefix CODE=123\n"),
    ] {
        let mut command = Command::new(env!("CARGO_BIN_EXE_branchcut"));
        command.arg("--cwd").arg(&fixtures).args([
            "--glob",
            "sample.txt",
            "--content",
            "CODE=[0-9]+",
        ]);
        if regex {
            command.arg("--regex");
        }

        let result = command.output().unwrap();
        assert!(
            result.status.success(),
            "{}",
            String::from_utf8_lossy(&result.stderr)
        );
        assert_eq!(String::from_utf8(result.stdout).unwrap(), expected);
    }
}

#[cfg(feature = "regex")]
#[test]
fn regex_subcommands_share_the_pattern_and_input_order() {
    let fixtures = Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures");
    for args in [
        &["find", "-E", r"^sam.*[.]txt$", "regex"][..],
        &["find", "--full-path", "-E", r"^regex/sam.*[.]txt$"][..],
        &["find", "-E", r"^sam.*[.]txt$", "regex/sample.txt"][..],
    ] {
        let result = Command::new(env!("CARGO_BIN_EXE_branchcut"))
            .current_dir(&fixtures)
            .args(args)
            .output()
            .unwrap();
        assert!(result.status.success(), "{:?}", result);
        assert_eq!(
            String::from_utf8(result.stdout).unwrap(),
            "regex/sample.txt\n",
            "{args:?}"
        );
    }
    let result = Command::new(env!("CARGO_BIN_EXE_branchcut"))
        .current_dir(&fixtures)
        .args(["grep", "-E", "CODE=[0-9]+", "regex/sample.txt"])
        .output()
        .unwrap();
    assert!(result.status.success(), "{:?}", result);
    assert_eq!(
        String::from_utf8(result.stdout).unwrap(),
        "regex/sample.txt:1:8:prefix CODE=123\n"
    );
}

#[cfg(not(feature = "regex"))]
#[test]
fn minimal_build_explains_how_to_enable_regex() {
    let fixtures = Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/regex");
    for subcommand in ["find", "grep"] {
        let result = Command::new(env!("CARGO_BIN_EXE_branchcut"))
            .current_dir(&fixtures)
            .args([subcommand, "-E", "sample"])
            .output()
            .unwrap();
        assert_eq!(result.status.code(), Some(2));
        assert!(result.stdout.is_empty());
        assert!(String::from_utf8_lossy(&result.stderr).contains("--features regex"));
    }
}
