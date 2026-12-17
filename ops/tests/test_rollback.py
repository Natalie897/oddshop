import os
import pathlib
import shutil
import subprocess
import tempfile

SOURCE = pathlib.Path(__file__).resolve().parents[1]
passed = 0

def check(condition, message):
    if not condition:
        raise AssertionError(message)

def run_case(name, scenario):
    global passed

    with tempfile.TemporaryDirectory(prefix="rollback-test-") as tmp:
        root = pathlib.Path(tmp)
        ops = root / "ops"
        state = root / ".deploy-state"
        mock = root / "mock"

        for directory in (ops, state, mock):
            directory.mkdir()

        for filename in ("deploy.sh", "rollback.sh", "recover.sh"):
            shutil.copyfile(SOURCE / filename, ops / filename)

        (root / ".env.production").write_text("TEST_ONLY=1\n")

        previous = "a" * 40
        current = "b" * 40

        (state / "current-release").write_text(current + "\n")
        (state / "previous-release").write_text(previous + "\n")

        log = root / "commands.log"

        def executable(name, content):
            path = mock / name
            path.write_text(content)
            path.chmod(0o755)

        executable("git", """#!/bin/bash
case "$1" in
    cat-file) exit 0 ;;
    status) exit 0 ;;
    diff)
        if [[ "$SCENARIO" == "incompatible" || "$SCENARIO" == "compose_changed" ]]; then
            exit 1
        fi
        exit 0
        ;;
    show)
        printf '# mock configuration %s\\n' "$2"
        exit 0
        ;;
    *)
        echo "Unexpected git command: $*" >&2
        exit 99
        ;;
esac
""")

        executable("docker", """#!/bin/bash
set -eu

printf '%s | %s\\n' "$RELEASE_SHA" "$*" >> "$TEST_LOG"

case "$*" in
    *" config --quiet"*)
        exit 0
        ;;
    *" pull "*)
        if [[ "$SCENARIO" == "pull_failure" ]]; then
            exit 1
        fi
        ;;
    *"prisma migrate status"*)
        if [[ "$SCENARIO" == "migration_failure" ]]; then
            exit 1
        fi
        ;;
    *" stop frontend backend"*)
        test -s .deploy-state/pending-release || \
            test -s .deploy-state/rollback-origin || \
            test -s .deploy-state/deploy-origin
        ;;
    *"pg_isready"*)
        if [[ "$SCENARIO" == "missing_db" ]]; then
            exit 1
        fi
        ;;
    *" up "*" db")
        exit 99
        ;;
    *"pg_dump"*)
        if [[ "$SCENARIO" == "backup_failure" ]]; then
            exit 1
        fi
        printf 'mock database backup\n'
        ;;
    *"pg_restore --list"*)
        cat > /dev/null
        ;;
    *" run "*" migration")
        if [[ "$SCENARIO" == "deploy_migration_failure" ]]; then
            exit 1
        fi
        ;;
    *" up "*)
        [[ "$*" == *"--pull never"* ]]

        if [[ "$SCENARIO" == "startup_failure" ]]; then
            exit 1
        fi
        ;;
    *"printenv SITE_ADDRESS"*)
        echo "oddshop.ru"
        ;;
    *" exec -T backend node "*)
        if [[ "$SCENARIO" == "internal_health_failure" ]]; then
            exit 1
        fi
        ;;
    *" ps"*)
        exit 0
        ;;
    *)
        echo "Unexpected Docker command: $*" >&2
        exit 99
        ;;
esac
""")

        executable("curl", """#!/bin/bash
case "$SCENARIO" in
    redirect)
        echo '{"status":"ok"}'
        echo 302
        exit 0
        ;;
    invalid_json)
        echo 'not json'
        ;;
    unhealthy)
        echo '{"status":"error"}'
        ;;
    https_failure)
        exit 22
        ;;
    *)
        echo '{"status":"ok"}'
        ;;
esac
echo 200
""")

        executable("mv", """#!/bin/bash
set -eu

if [[ "$SCENARIO" == "state_failure" && \
      "${@: -1}" == ".deploy-state/previous-release" ]]; then
    exit 1
fi

exec /bin/mv "$@"
""")

        executable("rm", """#!/bin/bash
set -eu

if [[ "$SCENARIO" == "cleanup_failure" && \
      "${@: -1}" == ".deploy-state/rollback-origin" ]]; then
    exit 1
fi

exec /bin/rm "$@"
""")

        env = os.environ.copy()
        env["PATH"] = str(mock) + ":" + env["PATH"]
        env["TEST_LOG"] = str(log)
        env["SCENARIO"] = scenario

        def execute(script, mode):
            env["SCENARIO"] = mode

            return subprocess.run(
                ["bash", str(ops / script)] + (["c" * 40] if script == "deploy.sh" else []),
                cwd=root,
                env=env,
                text=True,
                stdout=subprocess.PIPE,
                stderr=subprocess.STDOUT,
                timeout=30
            )

        def value(filename):
            return (state / filename).read_text().strip()

        def clean():
            return (
                not (state / "pending-release").exists()
                and not (state / "rollback-origin").exists()
                and not (state / "deploy-origin").exists()
            )

        def verify_recovery():
            result = execute("recover.sh", "healthy")

            check(result.returncode == 0, result.stdout)
            check(value("current-release") == current, "Wrong recovered current")
            check(value("previous-release") == previous, "Wrong recovered previous")
            check(clean(), "Recovery markers remain")

        try:
            if scenario.startswith("deploy:"):
                mode = scenario.split(":", 1)[1]
                target = "c" * 40

                if mode == "journal_only":
                    (state / "deploy-origin").write_text(
                        current + "\n" + previous + "\n" + target + "\n"
                    )
                    verify_recovery()

                elif mode == "conflicting_journals":
                    (state / "deploy-origin").write_text(
                        current + "\n" + previous + "\n" + target + "\n"
                    )
                    (state / "rollback-origin").write_text(
                        current + "\n" + previous + "\n"
                    )
                    result = execute("recover.sh", "healthy")
                    check(result.returncode != 0, "Conflicting journals accepted")
                    check(not log.exists(), "Docker called with conflicting journals")

                elif mode == "legacy_pending":
                    (state / "pending-release").write_text(target + "\n")
                    result = execute("recover.sh", "healthy")
                    check(result.returncode != 0, "Legacy recovery allowed")
                    check(not log.exists(), "Docker called during legacy recovery")

                elif mode == "missing_current":
                    (state / "current-release").unlink()
                    result = execute("deploy.sh", "healthy")
                    check(result.returncode != 0, "Bootstrap was allowed")
                    check(not log.exists(), "Docker called during bootstrap")

                else:
                    result = execute("deploy.sh", mode)

                    if mode == "healthy":
                        check(result.returncode == 0, result.stdout)
                        check(value("current-release") == target, "Wrong deployed SHA")
                        check(value("previous-release") == current, "Wrong previous SHA")
                        check(clean(), "Deployment markers remain")

                    elif mode in ("compose_changed", "pull_failure", "missing_db"):
                        check(result.returncode != 0, "Preflight should fail")
                        check(clean(), "Unexpected journal")
                        check(value("current-release") == current, "Current changed")
                        check(value("previous-release") == previous, "Previous changed")

                        commands = log.read_text() if log.exists() else ""
                        check(" stop frontend backend" not in commands, "Traffic stopped")

                    else:
                        check(result.returncode != 0, "Deployment should fail")
                        check(
                            (state / "deploy-origin").exists(),
                            "Deployment journal missing"
                        )
                        verify_recovery()

            elif scenario == "journal_only":
                (state / "rollback-origin").write_text(
                    current + "\n" + previous + "\n"
                )

                verify_recovery()

            elif scenario == "existing_pending":
                (state / "pending-release").write_text(previous + "\n")

                result = execute("rollback.sh", "healthy")

                check(result.returncode != 0, "Pending rollback was allowed")
                check(not log.exists(), "Docker called despite pending state")

            elif scenario == "recovery_failure":
                (state / "pending-release").write_text(previous + "\n")

                (state / "rollback-origin").write_text(
                    current + "\n" + previous + "\n"
                )

                result = execute("recover.sh", "startup_failure")

                check(result.returncode != 0, "Recovery should fail")
                check((state / "rollback-origin").exists(), "Journal lost")
                check((state / "pending-release").exists(), "Pending lost")

                verify_recovery()

            else:
                result = execute("rollback.sh", scenario)

                if scenario == "healthy":
                    check(result.returncode == 0, result.stdout)
                    check(value("current-release") == previous, "Wrong current")
                    check(value("previous-release") == current, "Wrong previous")
                    check(clean(), "Markers remain after success")

                elif scenario in (
                    "incompatible",
                    "pull_failure",
                    "migration_failure"
                ):
                    check(result.returncode != 0, "Preflight should fail")
                    check(clean(), "Unexpected transaction markers")
                    check(value("current-release") == current, "Current changed")
                    check(value("previous-release") == previous, "Previous changed")

                    commands = log.read_text() if log.exists() else ""
                    check(" stop frontend backend" not in commands, "Application stopped")

                else:
                    check(result.returncode != 0, "Rollback should fail")

                    check(
                        (state / "rollback-origin").exists(),
                        "Recovery journal missing"
                    )

                    if scenario == "state_failure":
                        check(value("current-release") == previous, "Partial state not reached")
                        check(value("previous-release") == previous, "Partial state not reproduced")

                    if scenario == "cleanup_failure":
                        check(
                            not (state / "pending-release").exists(),
                            "Pending should already be removed"
                        )

                    verify_recovery()

            passed += 1
            print("PASS:", name, flush=True)

        except Exception:
            if "result" in locals():
                print(result.stdout)

            if log.exists():
                print(log.read_text())

            raise

cases = [
    ("Successful rollback", "healthy"),
    ("Incompatible migrations blocked", "incompatible"),
    ("Image pull failure before downtime", "pull_failure"),
    ("Migration status failure before downtime", "migration_failure"),
    ("Startup failure and recovery", "startup_failure"),
    ("Invalid JSON and recovery", "invalid_json"),
    ("Unhealthy API and recovery", "unhealthy"),
    ("HTTPS failure and recovery", "https_failure"),
    ("Internal health failure and recovery", "internal_health_failure"),
    ("Interrupted release state update", "state_failure"),
    ("Interrupted marker cleanup", "cleanup_failure"),
    ("Recovery with journal only", "journal_only"),
    ("Existing pending release blocks rollback", "existing_pending"),
    ("Failed recovery retains journal", "recovery_failure"),
    ("Successful deployment", "deploy:healthy"),
    ("Missing database blocked", "deploy:missing_db"),
    ("HTTP redirect rejected", "deploy:redirect"),
    ("Compose changes blocked", "deploy:compose_changed"),
    ("Deploy image pull failure", "deploy:pull_failure"),
    ("Deploy backup failure and recovery", "deploy:backup_failure"),
    ("Deploy migration failure and recovery", "deploy:deploy_migration_failure"),
    ("Deploy startup failure and recovery", "deploy:startup_failure"),
    ("Deploy invalid JSON and recovery", "deploy:invalid_json"),
    ("Deploy interrupted state update", "deploy:state_failure"),
    ("Deploy recovery with journal only", "deploy:journal_only"),
    ("Conflicting journals blocked", "deploy:conflicting_journals"),
    ("Legacy pending state blocked", "deploy:legacy_pending"),
    ("Uninitialized deployment blocked", "deploy:missing_current")
]

for name, scenario in cases:
    run_case(name, scenario)

print(f"===== {passed}/{len(cases)} TESTS PASSED =====")
