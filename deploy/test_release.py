import subprocess
import unittest
from unittest.mock import Mock, patch

import release


class ReleaseTests(unittest.TestCase):
    @patch("release.smoke")
    @patch("release.subprocess.run")
    def test_deploy_migrates_once_before_start_and_rollback_skips_migrations(self, run, smoke):
        run.return_value.stdout = "https://store.example\n"
        for action in ("deploy", "rollback"):
            with self.subTest(action=action):
                run.reset_mock()
                smoke.reset_mock()
                release.release(action, "a" * 40)
                commands = [call.args[0] for call in run.call_args_list]
                migrations = [i for i, cmd in enumerate(commands) if "migrate" in cmd]
                self.assertEqual(len(migrations), int(action == "deploy"))
                start = next(i for i, cmd in enumerate(commands) if "up" in cmd)
                if migrations:
                    self.assertLess(migrations[0], start)
                self.assertEqual(run.call_args_list[start].kwargs["env"]["STORE_IMAGE"], "cust:" + "a" * 40)
                smoke.assert_called_once_with("https://store.example")

    @patch("release.subprocess.run")
    def test_migration_failure_stops_deployment(self, run):
        run.side_effect = [Mock(), Mock(), subprocess.CalledProcessError(1, "migrate")]
        with self.assertRaises(subprocess.CalledProcessError):
            release.release("deploy", "a" * 40)
        self.assertFalse(any("up" in call.args[0] for call in run.call_args_list))

    @patch("release.subprocess.run")
    def test_rejects_mutable_tags(self, run):
        with self.assertRaises(ValueError):
            release.release("rollback", "latest")
        run.assert_not_called()

    @patch("release.http.client.HTTPConnection")
    def test_smoke_requires_readiness_and_the_compiled_asset(self, client):
        response = client.return_value.getresponse.return_value
        response.status = 200
        response.read.side_effect = [b"ok", b'{"ready":false}']
        with self.assertRaisesRegex(RuntimeError, "not ready"):
            release.smoke("http://localhost")
        for asset in (b"", b"export {}"):
            response.read.side_effect = [
                b"ok", b'{"ready":true}', b'{"data":[]}', b'<script src="/build/assets/app-Ab1.js">', asset,
            ]
            if asset:
                release.smoke("http://localhost")
            else:
                with self.assertRaisesRegex(RuntimeError, "JavaScript"):
                    release.smoke("http://localhost")
            client.return_value.request.assert_called_with("GET", "/build/assets/app-Ab1.js")

    @patch("release.http.client.HTTPConnection")
    def test_html_fallback_for_second_script_fails_smoke(self, client):
        response = client.return_value.getresponse.return_value
        response.status = 200
        response.read.side_effect = [
            b"ok", b'{"ready":true}', b'{"data":[]}',
            b'<script src="/build/assets/app.js"></script><script src="/build/assets/page.js"></script>',
            b"export {}", b"<!doctype html>",
        ]
        with self.assertRaisesRegex(RuntimeError, "page.js"):
            release.smoke("http://localhost")

    @patch("release.http.client.HTTPConnection")
    def test_preload_alone_does_not_count_as_an_entry_script(self, client):
        response = client.return_value.getresponse.return_value
        response.status = 200
        response.read.side_effect = [
            b"ok", b'{"ready":true}', b'{"data":[]}',
            b'<link rel="modulepreload" href="/build/assets/chunk.js">',
        ]
        with self.assertRaisesRegex(RuntimeError, "Missing storefront"):
            release.smoke("http://localhost")
