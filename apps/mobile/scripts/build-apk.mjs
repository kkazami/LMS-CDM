#!/usr/bin/env node
// Builds a release APK for CdM LMS from a freshly generated android/ project.
//
//   pnpm --filter mobile build                 signed with your upload keystore
//   pnpm --filter mobile build --debug-signed  local test build with the debug key
//   pnpm --filter mobile build --skip-prebuild reuse the current android/ folder
//   pnpm --filter mobile build --all-abis      also include x86/x86_64 (emulators)
//   pnpm --filter mobile build --classic-ui    leave the redesigned ICS UI off
//
// By default only phone CPUs (arm64-v8a, armeabi-v7a) are built with two Gradle
// workers, which keeps the native build within a few GB of memory.
//
// Signing values come from the environment (see plugins/withReleaseSigning.js):
// LMS_UPLOAD_STORE_FILE, LMS_UPLOAD_STORE_PASSWORD, LMS_UPLOAD_KEY_ALIAS,
// LMS_UPLOAD_KEY_PASSWORD. They are passed to Gradle and never written to disk.
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = new Set(process.argv.slice(2));
const debugSigned = args.has('--debug-signed');
const skipPrebuild = args.has('--skip-prebuild');
const allAbis = args.has('--all-abis');
const isWindows = process.platform === 'win32';

function fail(message) {
  console.error(`\n✖ ${message}\n`);
  process.exit(1);
}

function run(command, commandArgs, options = {}) {
  console.log(`\n› ${command} ${commandArgs.join(' ')}`);
  const result = spawnSync(command, commandArgs, { stdio: 'inherit', shell: isWindows, ...options });
  if (result.status !== 0) fail(`${command} exited with code ${result.status ?? 'unknown'}.`);
}

// 1. Signing
const signingKeys = ['LMS_UPLOAD_STORE_FILE', 'LMS_UPLOAD_STORE_PASSWORD', 'LMS_UPLOAD_KEY_ALIAS', 'LMS_UPLOAD_KEY_PASSWORD'];
const missing = signingKeys.filter((key) => !process.env[key]);
const env = { ...process.env, NODE_ENV: 'production' };
if (missing.length === 0) {
  if (!existsSync(process.env.LMS_UPLOAD_STORE_FILE)) fail(`LMS_UPLOAD_STORE_FILE does not point to a file.`);
} else if (debugSigned) {
  console.warn('\n⚠ Building with the DEBUG key (--debug-signed). Use this APK for testing only;');
  console.warn('  it cannot be updated later by an APK signed with your real upload key.');
  for (const key of signingKeys) delete env[key];
} else {
  fail(`Release signing is not configured. Missing: ${missing.join(', ')}.\n`
    + '  Create a keystore once (keep it and its passwords safe, outside the repo):\n'
    + '    keytool -genkeypair -v -storetype PKCS12 -keystore cdm-lms-upload.jks -alias cdm-lms -keyalg RSA -keysize 2048 -validity 10000\n'
    + '  then set the four LMS_UPLOAD_* variables, or pass --debug-signed for a local test build.');
}

// 2. Crash reporting: without a Sentry token, skip the source-map upload step.
if (!env.SENTRY_AUTH_TOKEN) env.SENTRY_DISABLE_AUTO_UPLOAD = 'true';

// 2b. ICS look: the redesigned ICS screens and the study companion (pet) sit behind
// EXPO_PUBLIC_ICS_UI_V2, which the code keeps off unless set. Dev previews set it in
// the gitignored .env.development.local, which release builds never read, so the APK
// turns it on here. Pass --classic-ui (or set EXPO_PUBLIC_ICS_UI_V2=false) to opt out.
if (args.has('--classic-ui')) env.EXPO_PUBLIC_ICS_UI_V2 = 'false';
else if (env.EXPO_PUBLIC_ICS_UI_V2 === undefined) env.EXPO_PUBLIC_ICS_UI_V2 = 'true';
console.log(`ICS redesigned UI: ${env.EXPO_PUBLIC_ICS_UI_V2 === 'true' ? 'on' : 'off'}`);

// 3. Server URL sanity check
const apiUrl = env.EXPO_PUBLIC_API_URL;
if (apiUrl && !apiUrl.startsWith('https://')) fail(`EXPO_PUBLIC_API_URL must be HTTPS for a release build (got ${apiUrl}).`);
console.log(`Server: ${apiUrl || 'https://cdm-lms.vercel.app (default)'}`);

// 4. Android toolchain
if (!env.ANDROID_HOME && !env.ANDROID_SDK_ROOT) fail('ANDROID_HOME is not set. Install the Android SDK (Android Studio) and set ANDROID_HOME.');
if (!env.JAVA_HOME) {
  const studioJdk = isWindows
    ? 'C:\\Program Files\\Android\\Android Studio\\jbr'
    : process.platform === 'darwin' ? '/Applications/Android Studio.app/Contents/jbr/Contents/Home' : '/opt/android-studio/jbr';
  if (existsSync(studioJdk)) env.JAVA_HOME = studioJdk;
  else fail('JAVA_HOME is not set and Android Studio\'s bundled JDK was not found. Install JDK 17+ and set JAVA_HOME.');
  console.log(`Java: ${env.JAVA_HOME} (Android Studio JDK)`);
}

// 5. Regenerate android/ from app.json so it matches the installed Expo SDK.
if (!skipPrebuild) run('pnpm', ['exec', 'expo', 'prebuild', '--clean', '--platform', 'android', '--no-install'], { cwd: root, env });
else if (!existsSync(path.join(root, 'android'))) fail('android/ does not exist; run without --skip-prebuild.');

// 5b. CMake: the Android Gradle default (3.22) loops forever on Windows with
// libraries that use file(GLOB ... CONFIGURE_DEPENDS) ("build.ninja still
// dirty after 100 tries"). Use the newest CMake installed in the SDK instead.
const sdkDir = env.ANDROID_HOME || env.ANDROID_SDK_ROOT;
const cmakeVersions = existsSync(path.join(sdkDir, 'cmake'))
  ? readdirSync(path.join(sdkDir, 'cmake')).filter((v) => /^\d+\.\d+\.\d+$/.test(v))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
  : [];
const newestCmake = cmakeVersions.at(-1);
if (newestCmake && newestCmake.localeCompare('3.24.0', undefined, { numeric: true }) >= 0) {
  const localProps = path.join(root, 'android', 'local.properties');
  const cmakeDir = path.join(sdkDir, 'cmake', newestCmake).replaceAll('\\', '\\\\').replace(':', '\\:');
  const current = existsSync(localProps) ? readFileSync(localProps, 'utf8').split(/\r?\n/).filter((l) => l && !l.startsWith('cmake.dir=')) : [];
  writeFileSync(localProps, [...current, `cmake.dir=${cmakeDir}`].join('\n') + '\n');
  console.log(`CMake: ${newestCmake}`);
} else if (isWindows) {
  console.warn('\n⚠ Only CMake 3.22 is installed. If the build loops with "build.ninja still dirty",');
  console.warn('  install CMake 3.31 from Android Studio > SDK Manager > SDK Tools > CMake.');
}

// 6. Build
const gradlew = path.join(root, 'android', isWindows ? 'gradlew.bat' : 'gradlew');
const gradleArgs = ['assembleRelease', '--max-workers=2'];
if (!allAbis) gradleArgs.push('-PreactNativeArchitectures=arm64-v8a,armeabi-v7a');
console.log(`
› gradlew ${gradleArgs.join(' ')}`);
const gradle = spawnSync(gradlew, gradleArgs, { cwd: path.join(root, 'android'), env, stdio: 'inherit', shell: isWindows });
// Gradle and Kotlin daemons keep gigabytes of memory after the build.
spawnSync(gradlew, ['--stop'], { cwd: path.join(root, 'android'), env, stdio: 'ignore', shell: isWindows });
if (gradle.status !== 0) fail('Gradle build failed. If the log shows "insufficient memory", close other apps and retry with --skip-prebuild.');

// 7. Collect the APK
const built = path.join(root, 'android', 'app', 'build', 'outputs', 'apk', 'release', 'app-release.apk');
if (!existsSync(built)) fail(`Gradle finished but ${built} was not found.`);
const { expo } = JSON.parse(readFileSync(path.join(root, 'app.json'), 'utf8'));
const outDir = path.join(root, 'dist');
mkdirSync(outDir, { recursive: true });
const out = path.join(outDir, `CdM-LMS-${expo.version}-${expo.android.versionCode}${debugSigned ? '-debug-signed' : ''}.apk`);
copyFileSync(built, out);
console.log(`\n✔ APK ready: ${out}`);
if (debugSigned) console.log('  (debug-signed: for testing only)');
