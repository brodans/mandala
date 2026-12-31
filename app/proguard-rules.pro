-keepattributes *Annotation*,InnerClasses,Signature,SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile

# Dipanggil dari kode native.
-keep class org.maplibre.android.** { *; }
-keep class com.wireguard.android.backend.** { *; }
-dontwarn org.maplibre.**
-dontwarn javax.annotation.**
