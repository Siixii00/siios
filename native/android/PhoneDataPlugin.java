// 查手機看真實手機（只放進網頁版 APK，見 scripts/make-native.sh）。網頁端在 js/core/real-phone.js。
// 只在網頁端呼叫 read() 時讀一次，這裡不儲存任何內容、不在背景記錄。
package io.github.siixii00.siios;

import android.Manifest;
import android.app.AppOpsManager;
import android.app.Notification;
import android.app.usage.UsageEvents;
import android.app.usage.UsageStatsManager;
import android.content.ContentUris;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Process;
import android.provider.CalendarContract;
import android.provider.MediaStore;
import android.provider.Settings;
import android.service.notification.StatusBarNotification;
import android.util.Base64;
import android.util.Size;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@CapacitorPlugin(name = "PhoneData", permissions = {
    @Permission(alias = "calendar", strings = { Manifest.permission.READ_CALENDAR }),
    @Permission(alias = "photos14", strings = { "android.permission.READ_MEDIA_IMAGES", "android.permission.READ_MEDIA_VISUAL_USER_SELECTED" }),
    @Permission(alias = "photos13", strings = { "android.permission.READ_MEDIA_IMAGES" }),
    @Permission(alias = "photosOld", strings = { Manifest.permission.READ_EXTERNAL_STORAGE })
})
public class PhoneDataPlugin extends Plugin {

    @PluginMethod
    public void status(PluginCall call) {
        call.resolve(new JSObject()
            .put("usage", hasUsage())
            .put("calendar", has(Manifest.permission.READ_CALENDAR))
            .put("notifications", hasNotifications())
            .put("photos", hasPhotos()));
    }

    @PluginMethod
    public void request(PluginCall call) {
        String kind = call.getString("kind", "");
        if ("usage".equals(kind)) {
            open(call, new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS));
        } else if ("notifications".equals(kind)) {
            open(call, new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS));
        } else if ("calendar".equals(kind)) {
            requestPermissionForAlias("calendar", call, "asked");
        } else if ("photos".equals(kind)) {
            String alias = Build.VERSION.SDK_INT >= 34 ? "photos14" : Build.VERSION.SDK_INT >= 33 ? "photos13" : "photosOld";
            requestPermissionForAlias(alias, call, "asked");
        } else {
            call.reject("unknown kind");
        }
    }

    @PermissionCallback
    private void asked(PluginCall call) {
        call.resolve();
    }

    // 「允許受限制的設定」在 App 資訊頁
    @PluginMethod
    public void appSettings(PluginCall call) {
        open(call, new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", getContext().getPackageName(), null)));
    }

    @PluginMethod
    public void read(PluginCall call) {
        try {
            List<String> kinds = call.getArray("kinds").toList();
            JSObject out = new JSObject();
            if (kinds.contains("usage") && hasUsage()) out.put("usage", usage());
            if (kinds.contains("calendar") && has(Manifest.permission.READ_CALENDAR)) out.put("calendar", events());
            if (kinds.contains("notifications") && hasNotifications()) out.put("notifications", notifications());
            if (kinds.contains("photos") && hasPhotos()) out.put("photos", photos());
            call.resolve(out);
        } catch (Exception e) {
            call.reject(e.getMessage(), e);
        }
    }

    private void open(PluginCall call, Intent intent) {
        try {
            getActivity().startActivity(intent);
            call.resolve();
        } catch (Exception e) {
            call.reject("打不開設定頁，請自己到手機的「設定」裡找", e);
        }
    }

    private boolean has(String permission) {
        return ContextCompat.checkSelfPermission(getContext(), permission) == PackageManager.PERMISSION_GRANTED;
    }

    private boolean hasPhotos() {
        if (Build.VERSION.SDK_INT >= 34 && has("android.permission.READ_MEDIA_VISUAL_USER_SELECTED")) return true;
        return has(Build.VERSION.SDK_INT >= 33 ? "android.permission.READ_MEDIA_IMAGES" : Manifest.permission.READ_EXTERNAL_STORAGE);
    }

    @SuppressWarnings("deprecation")
    private boolean hasUsage() {
        AppOpsManager ops = (AppOpsManager) getContext().getSystemService(Context.APP_OPS_SERVICE);
        int mode = ops.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), getContext().getPackageName());
        return mode == AppOpsManager.MODE_ALLOWED;
    }

    private boolean hasNotifications() {
        return NotificationManagerCompat.getEnabledListenerPackages(getContext()).contains(getContext().getPackageName());
    }

    private String label(String pkg) {
        PackageManager pm = getContext().getPackageManager();
        try {
            return pm.getApplicationLabel(pm.getApplicationInfo(pkg, 0)).toString();
        } catch (PackageManager.NameNotFoundException e) {
            return pkg;
        }
    }

    private JSObject usage() {
        Calendar midnight = Calendar.getInstance();
        midnight.set(Calendar.HOUR_OF_DAY, 0);
        midnight.set(Calendar.MINUTE, 0);
        midnight.set(Calendar.SECOND, 0);
        midnight.set(Calendar.MILLISECOND, 0);
        long today = midnight.getTimeInMillis();
        midnight.add(Calendar.DAY_OF_MONTH, -1);
        return new JSObject()
            .put("today", appsBetween(today, System.currentTimeMillis()))
            .put("yesterday", appsBetween(midnight.getTimeInMillis(), today));
    }

    // 用事件算前景時間：queryUsageStats 的區間對不齊日期，會把前幾天的算進來
    private JSArray appsBetween(long start, long end) {
        UsageStatsManager manager = (UsageStatsManager) getContext().getSystemService(Context.USAGE_STATS_SERVICE);
        UsageEvents events = manager.queryEvents(start, end);
        UsageEvents.Event event = new UsageEvents.Event();
        Map<String, Long> open = new HashMap<>();
        Map<String, Long> total = new HashMap<>();
        Map<String, Long> last = new HashMap<>();
        while (events.hasNextEvent()) {
            events.getNextEvent(event);
            String pkg = event.getPackageName();
            int type = event.getEventType();
            long at = event.getTimeStamp();
            if (type == UsageEvents.Event.MOVE_TO_FOREGROUND) {
                if (!open.containsKey(pkg)) open.put(pkg, at);
            } else if (type == UsageEvents.Event.MOVE_TO_BACKGROUND) {
                Long from = open.remove(pkg);
                if (from != null) add(total, last, pkg, from, at);
            } else if (type == 16) { // 螢幕關掉（SCREEN_NON_INTERACTIVE）
                for (Map.Entry<String, Long> e : open.entrySet()) add(total, last, e.getKey(), e.getValue(), at);
                open.clear();
            }
        }
        for (Map.Entry<String, Long> e : open.entrySet()) add(total, last, e.getKey(), e.getValue(), end);

        PackageManager pm = getContext().getPackageManager();
        ResolveInfo home = pm.resolveActivity(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME), PackageManager.MATCH_DEFAULT_ONLY);
        String launcher = home == null ? "" : home.activityInfo.packageName;
        List<String> apps = new ArrayList<>(total.keySet());
        apps.sort((a, b) -> Long.compare(total.get(b), total.get(a)));
        JSArray out = new JSArray();
        for (String pkg : apps) {
            long minutes = total.get(pkg) / 60000;
            // 只列看得到圖示的 App，桌面本身不算
            if (minutes < 1 || pkg.equals(launcher) || pm.getLaunchIntentForPackage(pkg) == null) continue;
            out.put(new JSObject().put("app", label(pkg)).put("minutes", minutes).put("last", (long) last.get(pkg)));
            if (out.length() == 6) break;
        }
        return out;
    }

    private void add(Map<String, Long> total, Map<String, Long> last, String pkg, long from, long to) {
        total.merge(pkg, to - from, Long::sum);
        last.merge(pkg, to, Math::max);
    }

    private JSArray events() {
        long now = System.currentTimeMillis();
        String[] columns = { CalendarContract.Instances.TITLE, CalendarContract.Instances.BEGIN, CalendarContract.Instances.ALL_DAY };
        Uri.Builder uri = CalendarContract.Instances.CONTENT_URI.buildUpon();
        ContentUris.appendId(uri, now);
        ContentUris.appendId(uri, now + 7L * 24 * 60 * 60 * 1000);
        JSArray out = new JSArray();
        try (Cursor c = getContext().getContentResolver().query(uri.build(), columns, null, null, CalendarContract.Instances.BEGIN + " ASC")) {
            while (c != null && c.moveToNext() && out.length() < 10) {
                out.put(new JSObject().put("title", c.getString(0)).put("begin", c.getLong(1)).put("allDay", c.getInt(2) == 1));
            }
        }
        return out;
    }

    private JSArray notifications() {
        JSArray out = new JSArray();
        StatusBarNotification[] current = NotificationReader.current(getContext());
        if (current == null) return out;
        java.util.Arrays.sort(current, (a, b) -> Long.compare(b.getPostTime(), a.getPostTime()));
        for (StatusBarNotification item : current) {
            Notification n = item.getNotification();
            // 常駐通知（播放器、下載中）和群組摘要不算
            if (item.isOngoing() || (n.flags & Notification.FLAG_GROUP_SUMMARY) != 0) continue;
            if (item.getPackageName().equals(getContext().getPackageName())) continue;
            Bundle extras = n.extras;
            CharSequence title = extras.getCharSequence(Notification.EXTRA_TITLE);
            CharSequence text = extras.getCharSequence(Notification.EXTRA_TEXT);
            if (title == null && text == null) continue;
            out.put(new JSObject()
                .put("app", label(item.getPackageName()))
                .put("title", title == null ? "" : title.toString())
                .put("text", text == null ? "" : text.toString()));
            if (out.length() == 20) break; // 網頁端還會濾掉驗證碼，再取前 8 則
        }
        return out;
    }

    private JSArray photos() throws Exception {
        String[] columns = { MediaStore.Images.Media._ID, MediaStore.Images.Media.DATE_TAKEN, MediaStore.Images.Media.DATE_ADDED };
        JSArray out = new JSArray();
        try (Cursor c = getContext().getContentResolver().query(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, columns, null, null, MediaStore.Images.Media.DATE_ADDED + " DESC")) {
            while (c != null && c.moveToNext() && out.length() < 4) {
                Uri uri = ContentUris.withAppendedId(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, c.getLong(0));
                long taken = c.getLong(1) > 0 ? c.getLong(1) : c.getLong(2) * 1000;
                JSObject photo = new JSObject().put("taken", taken);
                String data = thumbnail(uri);
                if (data != null) photo.put("data", data);
                out.put(photo);
            }
        }
        return out;
    }

    private String thumbnail(Uri uri) {
        try {
            Bitmap bitmap;
            if (Build.VERSION.SDK_INT >= 29) {
                bitmap = getContext().getContentResolver().loadThumbnail(uri, new Size(512, 512), null);
            } else {
                BitmapFactory.Options options = new BitmapFactory.Options();
                options.inJustDecodeBounds = true;
                try (InputStream in = getContext().getContentResolver().openInputStream(uri)) {
                    BitmapFactory.decodeStream(in, null, options);
                }
                options.inSampleSize = Math.max(1, Math.max(options.outWidth, options.outHeight) / 512);
                options.inJustDecodeBounds = false;
                try (InputStream in = getContext().getContentResolver().openInputStream(uri)) {
                    bitmap = BitmapFactory.decodeStream(in, null, options);
                }
            }
            if (bitmap == null) return null;
            ByteArrayOutputStream bytes = new ByteArrayOutputStream();
            bitmap.compress(Bitmap.CompressFormat.JPEG, 70, bytes);
            return "data:image/jpeg;base64," + Base64.encodeToString(bytes.toByteArray(), Base64.NO_WRAP);
        } catch (Exception e) {
            return null; // 壞掉或只在雲端的照片：只給時間
        }
    }
}
