import java.util.Properties

plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.serialization)
    alias(libs.plugins.compose.compiler)
}

val local =
    Properties().apply {
        rootProject.file(".env").takeIf { it.exists() }?.inputStream()?.use(::load)
    }

fun secret(name: String): String = (System.getenv(name) ?: local.getProperty(name)).orEmpty()

android {
    namespace = "com.mandala.net"
    compileSdk { version = release(37) { minorApiLevel = 1 } }

    defaultConfig {
        applicationId = "com.mandala.net"
        minSdk = 26
        targetSdk = 36
        versionName = libs.versions.version.name.get()
        versionCode = libs.versions.version.code.get().toInt()
        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
        ndk { abiFilters += listOf("arm64-v8a", "armeabi-v7a") }
    }

    androidResources { localeFilters += listOf("in", "en") }

    signingConfigs {
        create("release") {
            enableV2Signing = true
            enableV3Signing = true
            secret("ANDROID_KEYSTORE_PATH")
                .takeIf { it.isNotBlank() }
                ?.let {
                    storeFile = rootProject.file(it)
                    storePassword = secret("ANDROID_KEYSTORE_PASSWORD")
                    keyAlias = secret("ANDROID_KEY_ALIAS")
                    keyPassword = secret("ANDROID_KEY_PASSWORD")
                }
        }
    }

    buildTypes {
        // Uji layar berjalan di emulator x86_64.
        debug { ndk { abiFilters += "x86_64" } }
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro",
            )
            signingConfig = signingConfigs.getByName("release").takeIf { it.storeFile != null }
        }
    }

    buildFeatures {
        buildConfig = true
        compose = true
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
        isCoreLibraryDesugaringEnabled = true
    }
    packaging {
        resources.excludes +=
            setOf("META-INF/{AL2.0,LGPL2.1}", "META-INF/*.version", "DebugProbesKt.bin")
    }
    lint { checkReleaseBuilds = false }
}

dependencies {
    implementation(projects.core)
    implementation(platform(libs.compose.bom))
    implementation(libs.compose.ui)
    implementation(libs.compose.foundation)
    implementation(libs.compose.animation)
    implementation(libs.compose.material3)
    implementation(libs.compose.material.icons)
    implementation(libs.activity.compose)
    implementation(libs.lifecycle.runtime.compose)
    implementation(libs.lifecycle.viewmodel.compose)
    implementation(libs.savedstate)
    implementation(libs.core.ktx)
    implementation(libs.splashscreen)
    implementation(libs.play.services.location)
    implementation(libs.maplibre)
    implementation(libs.wireguard)
    implementation(libs.okhttp)
    implementation(libs.coroutines.android)
    coreLibraryDesugaring(libs.desugar)
    androidTestImplementation(libs.test.runner)
    androidTestImplementation(libs.test.junit)
    androidTestImplementation(libs.test.uiautomator)
}
