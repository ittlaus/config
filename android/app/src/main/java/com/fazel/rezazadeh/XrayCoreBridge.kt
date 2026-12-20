package com.fazel.rezazadeh

import java.lang.reflect.Proxy

/**
 * Reflection-safe wrapper around 2dust/AndroidLibXrayLite (libv2ray.aar).
 * Compiles cleanly whether libv2ray.aar is bundled during CI or inspected locally,
 * and tolerates minor method signature changes across AndroidLibXrayLite releases.
 */
object XrayCoreBridge {
    private const val LIB_CLASS = "libv2ray.Libv2ray"
    private const val CALLBACK_CLASS = "libv2ray.CoreCallbackHandler"

    fun isAvailable(): Boolean {
        return try {
            Class.forName(LIB_CLASS)
            true
        } catch (_: Throwable) {
            false
        }
    }

    fun getVersion(): String {
        return try {
            val clazz = Class.forName(LIB_CLASS)
            val method = clazz.methods.firstOrNull {
                (it.name == "checkVersionX" || it.name == "checkVersion") && it.parameterTypes.isEmpty()
            }
            (method?.invoke(null) as? String) ?: ""
        } catch (_: Throwable) {
            ""
        }
    }

    fun initCoreEnv(assetDir: String) {
        try {
            val clazz = Class.forName(LIB_CLASS)
            val m2 = clazz.methods.firstOrNull {
                it.name == "initCoreEnv" && it.parameterTypes.size == 2
            }
            if (m2 != null) {
                m2.invoke(null, assetDir, "")
                return
            }
            val m1 = clazz.methods.firstOrNull {
                it.name == "initCoreEnv" && it.parameterTypes.size == 1
            }
            m1?.invoke(null, assetDir)
        } catch (_: Throwable) {
            // Optional env setup failed gracefully
        }
    }

    fun measureOutboundDelay(configJson: String, testUrl: String): Long {
        return try {
            val clazz = Class.forName(LIB_CLASS)
            val method = clazz.methods.firstOrNull {
                it.name == "measureOutboundDelay" && it.parameterTypes.size == 2
            } ?: return -1L
            val res = method.invoke(null, configJson, testUrl)
            when (res) {
                is Long -> res
                is Int -> res.toLong()
                else -> -1L
            }
        } catch (_: Throwable) {
            -1L
        }
    }

    fun createController(
        onProtect: ((Int) -> Boolean)? = null,
        onEmit: (Long, String?) -> Unit
    ): Any? {
        return try {
            val libClazz = Class.forName(LIB_CLASS)
            val cbClazz = Class.forName(CALLBACK_CLASS)
            val proxy = Proxy.newProxyInstance(
                cbClazz.classLoader,
                arrayOf(cbClazz)
            ) { _, method, args ->
                when (method.name) {
                    "onEmitStatus" -> {
                        val code = (args?.getOrNull(0) as? Number)?.toLong() ?: 0L
                        val msg = args?.getOrNull(1) as? String
                        onEmit(code, msg)
                        0L
                    }
                    "protect" -> {
                        val fd = (args?.getOrNull(0) as? Number)?.toInt() ?: -1
                        if (fd >= 0 && onProtect != null) onProtect(fd) else true
                    }
                    "startup", "shutdown" -> 0L
                    else -> {
                        when (method.returnType) {
                            java.lang.Long.TYPE -> 0L
                            java.lang.Integer.TYPE -> 0
                            java.lang.Boolean.TYPE -> false
                            else -> null
                        }
                    }
                }
            }
            val ctor = libClazz.methods.firstOrNull {
                it.name == "newCoreController" && it.parameterTypes.size == 1
            } ?: return null
            ctor.invoke(null, proxy)
        } catch (_: Throwable) {
            null
        }
    }

    fun startLoop(controller: Any, configJson: String, tunFd: Int): Result<Unit> {
        return try {
            val methods = controller.javaClass.methods
            val withTun = methods.firstOrNull {
                it.name == "startLoop" && it.parameterTypes.size == 2
            }
            if (withTun != null) {
                val p1 = withTun.parameterTypes[1]
                val fdArg: Any = if (p1 == java.lang.Long.TYPE) tunFd.toLong() else tunFd
                withTun.invoke(controller, configJson, fdArg)
                return Result.success(Unit)
            }
            val oneArg = methods.firstOrNull {
                it.name == "startLoop" && it.parameterTypes.size == 1
            }
            if (oneArg != null) {
                oneArg.invoke(controller, configJson)
                return Result.success(Unit)
            }
            Result.failure(IllegalStateException("متد startLoop در libv2ray.aar یافت نشد."))
        } catch (t: Throwable) {
            val cause = t.cause ?: t
            Result.failure(cause)
        }
    }

    fun stopLoop(controller: Any?) {
        if (controller == null) return
        try {
            val method = controller.javaClass.methods.firstOrNull {
                it.name == "stopLoop" && it.parameterTypes.isEmpty()
            }
            method?.invoke(controller)
        } catch (_: Throwable) {
            // ignore shutdown error
        }
    }

    fun measureActiveDelay(controller: Any?, testUrl: String): Long {
        if (controller == null) return -1L
        return try {
            val method = controller.javaClass.methods.firstOrNull {
                it.name == "measureDelay" && it.parameterTypes.size == 1
            } ?: return -1L
            val res = method.invoke(controller, testUrl)
            when (res) {
                is Long -> res
                is Int -> res.toLong()
                else -> -1L
            }
        } catch (_: Throwable) {
            -1L
        }
    }
}
