package com.riftmancer.app;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Local plugin: finds the PC on the network (mDNS), see DiscoveryPlugin.
        registerPlugin(DiscoveryPlugin.class);
        // Keeps the screen on during a game (score counter), see ScreenPlugin.
        registerPlugin(ScreenPlugin.class);
        // Prototype : serveur HTTP de la salle hébergée par le téléphone, see HostPlugin.
        registerPlugin(HostPlugin.class);
        // Planche de deck envoyée à Discord, see SharePlugin.
        registerPlugin(SharePlugin.class);
        // Notification « nouvelle banlist / règles », see NotifyPlugin.
        registerPlugin(NotifyPlugin.class);
        // Scanner natif ONNX Runtime (NNAPI, repli XNNPACK), see OnnxPlugin.
        registerPlugin(OnnxPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
