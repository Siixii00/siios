// 蓋掉 Capacitor 產生的 MainActivity：多註冊 PhoneData 外掛。
package io.github.siixii00.siios;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(PhoneDataPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
