// 「通知存取權」要有一個服務才開得起來。這裡不記錄任何通知，查手機時才讀通知列上現有的。
package io.github.siixii00.siios;

import android.content.ComponentName;
import android.content.Context;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;

public class NotificationReader extends NotificationListenerService {
    private static volatile NotificationReader live;

    @Override
    public void onListenerConnected() {
        live = this;
    }

    @Override
    public void onListenerDisconnected() {
        live = null;
    }

    static StatusBarNotification[] current(Context context) {
        NotificationReader reader = live;
        if (reader == null) {
            requestRebind(new ComponentName(context, NotificationReader.class));
            for (int i = 0; i < 20 && live == null; i++) {
                try { Thread.sleep(100); } catch (InterruptedException e) { break; }
            }
            reader = live;
        }
        return reader == null ? null : reader.getActiveNotifications();
    }
}
