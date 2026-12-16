// Small build-time change to @capacitor/local-notifications (run by `npm run www`, before Gradle compiles the
// plugin from node_modules): notification buttons whose id starts with "bg-" ("Done", "In 10 min") go to
// BloomActionReceiver in the background instead of opening the app.
// If a plugin update changes the code below, the build still works: those buttons then open the app, and the
// web side handles the same ids there (see onAction in native-src/native.js). A warning says so in the CI log.
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const file = path.join(root, 'node_modules/@capacitor/local-notifications/android/src/main/kotlin/com/capacitorjs/plugins/localnotifications/LocalNotificationManager.kt');
const MARK = '// Bloom: background buttons';

const before = `                val actionIntent = buildIntent(localNotification, notificationAction.id)
                val actionPendingIntent = PendingIntent.getActivity(
                    context,
                    id + (notificationAction.id?.hashCode() ?: 0),
                    actionIntent,
                    flags
                )`;
const after = `                val actionIntent = buildIntent(localNotification, notificationAction.id)
                ${MARK} ("bg-…" ids) are handled by com.makaveli20.bloom.BloomActionReceiver without opening the app.
                val actionPendingIntent = if (notificationAction.id?.startsWith("bg-") == true) {
                    val bg = Intent()
                    bg.setClassName(context, "com.makaveli20.bloom.BloomActionReceiver")
                    bg.action = "com.makaveli20.bloom.NOTIFICATION_ACTION"
                    bg.putExtras(actionIntent)
                    PendingIntent.getBroadcast(context, id + (notificationAction.id?.hashCode() ?: 0), bg, flags)
                } else {
                    PendingIntent.getActivity(
                        context,
                        id + (notificationAction.id?.hashCode() ?: 0),
                        actionIntent,
                        flags
                    )
                }`;

function warn(msg) {
  console.log(process.env.GITHUB_ACTIONS ? `::warning::${msg}` : `warning: ${msg}`);
}

if (!fs.existsSync(file)) {
  warn('local-notifications source not found; notification buttons will open the app.');
} else {
  const src = fs.readFileSync(file, 'utf8');
  if (src.includes(MARK)) {
    console.log('local-notifications: background buttons already patched');
  } else if (!src.includes(before) || !/^import android\.content\.Intent$/m.test(src)) {
    warn('local-notifications changed shape; notification buttons will open the app (scripts/patch-plugins.mjs).');
  } else {
    fs.writeFileSync(file, src.replace(before, after));
    console.log('local-notifications: background buttons patched');
  }
}
