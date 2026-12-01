package com.rajat.myday;

import com.getcapacitor.BridgeActivity;
import com.rajat.myday.widget.WidgetHelper;

public class MainActivity extends BridgeActivity {

    @Override
    public void onResume() {
        super.onResume();
        try {
            WidgetHelper.refreshAllWidgetsAsync(this);
        } catch (Throwable ignored) {
            // Never block or crash app launch on widget refresh
        }
    }

    @Override
    public void onPause() {
        super.onPause();
        try {
            WidgetHelper.refreshAllWidgetsAsync(this);
        } catch (Throwable ignored) {
            // Ignore widget refresh errors on pause
        }
    }
}
