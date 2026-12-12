import os,subprocess,tempfile,unittest
from pathlib import Path
HERE=Path(__file__).parent
# The test changes only the host path guard to its private temporary root.
# All control flow and PHP command text are unchanged; php is a synthetic CLI.
class RedisLifecycleTests(unittest.TestCase):
    def setUp(self):
        td=tempfile.TemporaryDirectory();self.addCleanup(td.cleanup);self.d=Path(td.name)
        self.wp=self.d/'wp';self.plugin=self.wp/'wp-content/plugins/redis-cache';self.plugin.parent.mkdir(parents=True)
        self.drop=self.wp/'wp-content/object-cache.php';self.log=self.d/'commands';self.log.touch()
        self.script=self.d/'lifecycle.sh';self.script.write_text((HERE/'redis-fixture-lifecycle.sh').read_text().replace('== /tmp/wu008-wordpress','== "$TEST_WP"'))
        php=self.d/'php';php.write_text('''#!/bin/bash
set -eu
shift 2
printf '%s\\n' "$1 ${2:-}" >> "$TEST_LOG"
case "$1 ${2:-}" in
  'eval '*BASELINE*) exit "${BASELINE_STATUS:-0}";;
  'eval '*RESTORE_INCOMPLETE*) exit "${RESTORE_STATUS:-0}";;
  'redis disable') if [[ ${DISABLE_FAIL:-0} == 1 ]]; then exit 8; fi; rm -f "$TEST_WP/wp-content/object-cache.php";;
  'plugin deactivate') exit "${DEACTIVATE_STATUS:-0}";;
  'plugin delete') if [[ ${DELETE_FAIL:-0} == 1 ]]; then exit 8; fi; rmdir "$TEST_WP/wp-content/plugins/redis-cache";;
  *) exit 99;;
esac
''');php.chmod(0o755)
        self.env=dict(os.environ,PATH=str(self.d)+':'+os.environ['PATH'],TEST_WP=str(self.wp),WU008_WP_PATH=str(self.wp),WU008_WP_CLI='stub',TEST_LOG=str(self.log),SCRIPT=str(self.script))
    def run_step(self,body='',**extra):
        return subprocess.run(['bash','-c','set -euo pipefail\nsource "$SCRIPT"\nredis_fixture_begin\n'+body],env=dict(self.env,**extra),capture_output=True,text=True,timeout=10)
    def installed(self):return 'mkdir "$TEST_WP/wp-content/plugins/redis-cache"\ntouch "$TEST_WP/wp-content/object-cache.php"\n'
    def assert_clean(self):self.assertFalse(self.plugin.exists());self.assertFalse(self.drop.exists())
    def test_normal(self):
        p=self.run_step(self.installed());self.assertEqual(p.returncode,0,p.stderr);self.assert_clean();self.assertIn('CLEANUP_PASS',p.stdout)
    def test_prior_failure_preserved(self):
        p=self.run_step(self.installed()+'exit 7');self.assertEqual(p.returncode,7);self.assert_clean()
    def test_preexisting_plugin_not_touched(self):
        self.plugin.mkdir();p=self.run_step();self.assertNotEqual(p.returncode,0);self.assertTrue(self.plugin.is_dir());self.assertEqual(self.log.read_text(),'')
    def test_preexisting_dropin_not_touched(self):
        self.drop.write_text('unrelated');p=self.run_step();self.assertNotEqual(p.returncode,0);self.assertEqual(self.drop.read_text(),'unrelated')
    def test_baseline_failure_no_cleanup(self):
        p=self.run_step(BASELINE_STATUS='8');self.assertNotEqual(p.returncode,0);self.assertNotIn('plugin delete',self.log.read_text())
    def test_partial_install(self):
        p=self.run_step('mkdir "$TEST_WP/wp-content/plugins/redis-cache"\nexit 9');self.assertEqual(p.returncode,9);self.assert_clean()
    def test_cleanup_disable_failure(self):
        p=self.run_step(self.installed(),DISABLE_FAIL='1');self.assertNotEqual(p.returncode,0);self.assertIn('CLEANUP_INCOMPLETE',p.stderr);self.assertTrue(self.drop.exists());self.assertTrue(self.plugin.exists());self.assertNotIn('CLEANUP_PASS',p.stdout)
    def test_delete_failure(self):
        p=self.run_step(self.installed(),DELETE_FAIL='1');self.assertNotEqual(p.returncode,0);self.assertTrue(self.plugin.exists())
    def test_deactivation_failure_not_hidden(self):
        p=self.run_step(self.installed(),DEACTIVATE_STATUS='8');self.assertNotEqual(p.returncode,0);self.assert_clean()
    def test_fresh_readback_failure(self):
        p=self.run_step(self.installed(),RESTORE_STATUS='8');self.assertNotEqual(p.returncode,0);self.assert_clean();self.assertIn('CLEANUP_INCOMPLETE',p.stderr)
    def test_join_both_workers_before_cleanup(self):
        body=self.installed()+'''(sleep .15; echo WORKER_A_DONE >> "$TEST_LOG") &
redis_a=$!
(exit 4) &
redis_b=$!
redis_fixture_join
'''
        p=self.run_step(body);self.assertNotEqual(p.returncode,0);self.assert_clean();log=self.log.read_text();self.assertLess(log.index('WORKER_A_DONE'),log.index('redis disable'))
    def test_changed_symlink_preserved(self):
        target=self.d/'unrelated';target.write_text('keep');p=self.run_step('ln -s '+str(target)+' "$TEST_WP/wp-content/object-cache.php"');self.assertNotEqual(p.returncode,0);self.assertTrue(self.drop.is_symlink());self.assertEqual(target.read_text(),'keep')
if __name__=='__main__':unittest.main()
