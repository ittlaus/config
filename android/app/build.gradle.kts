plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.fazel.rezazadeh"
    compileSdk = 34

    defaultConfig {
        applicationId = "com.fazel.rezazadeh"
        minSdk = 24
        targetSdk = 34
        versionCode = 6
        versionName = "2.3.1"
    }

    androidResources {
        noCompress += listOf("dat")
    }

    signingConfigs {
        val keystorePath = System.getenv("KEYSTORE_FILE")
        if (!keystorePath.isNullOrBlank() && file(keystorePath).exists()) {
            val stableSigning = create("release") {
                storeFile = file(keystorePath)
                storePassword = (System.getenv("KEYSTORE_PASSWORD") ?: "").trim()
                keyAlias = (System.getenv("KEY_ALIAS") ?: "").trim()
                keyPassword = (System.getenv("KEY_PASSWORD") ?: "").trim()
                enableV1Signing = true
                enableV2Signing = true
                enableV3Signing = true
            }
            getByName("debug") {
                storeFile = stableSigning.storeFile
                storePassword = stableSigning.storePassword
                keyAlias = stableSigning.keyAlias
                keyPassword = stableSigning.keyPassword
                enableV1Signing = true
                enableV2Signing = true
                enableV3Signing = true
            }
        } else {
            getByName("debug") {
                enableV1Signing = true
                enableV2Signing = true
                enableV3Signing = true
            }
        }
    }

    buildTypes {
        getByName("debug") {
            signingConfig = signingConfigs.getByName("debug")
        }
        release {
            isDebuggable = false
            isMinifyEnabled = false
            isShrinkResources = false
            signingConfigs.findByName("release")?.let {
                signingConfig = it
            }
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    implementation(fileTree(mapOf("dir" to "libs", "include" to listOf("*.jar", "*.aar"))))
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.8.1")
}
