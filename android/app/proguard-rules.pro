# Keep JavascriptInterface bridge methods intact under R8 minification
-keepclassmembers class com.anayacraft.dairyerp.WebAppBridge {
    @android.webkit.JavascriptInterface <methods>;
}
-keepattributes JavascriptInterface
-keepattributes *Annotation*
