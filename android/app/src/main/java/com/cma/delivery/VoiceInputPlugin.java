package com.cma.delivery;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.speech.RecognizerIntent;

import androidx.activity.result.ActivityResult;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.util.ArrayList;

/**
 * Listens once with the phone's speech screen (Google) and returns what was said.
 * The speech app records the voice, so this app needs no microphone permission.
 * Resolves { texts: [best, ...] }, or { cancelled: true }.
 */
@CapacitorPlugin(name = "VoiceInput")
public class VoiceInputPlugin extends Plugin {

    @PluginMethod
    public void listen(PluginCall call) {
        Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, call.getString("language", "en-IN"));
        intent.putExtra(RecognizerIntent.EXTRA_PROMPT, call.getString("prompt", "Say the order"));
        intent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 5);

        try {
            startActivityForResult(call, intent, "onHeard");
        } catch (ActivityNotFoundException error) {
            call.reject("No speech app on this phone", "NO_APP", error);
        }
    }

    @ActivityCallback
    private void onHeard(PluginCall call, ActivityResult result) {
        if (call == null) return;

        ArrayList<String> texts = result.getData() != null
            ? result.getData().getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)
            : null;

        if (result.getResultCode() != Activity.RESULT_OK || texts == null || texts.isEmpty()) {
            JSObject cancelled = new JSObject();
            cancelled.put("cancelled", true);
            call.resolve(cancelled);
            return;
        }

        JSObject heard = new JSObject();
        heard.put("texts", new JSArray(texts));
        call.resolve(heard);
    }
}
