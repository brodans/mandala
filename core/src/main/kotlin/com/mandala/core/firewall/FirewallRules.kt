package com.mandala.core.firewall

import kotlinx.serialization.Serializable

enum class Link {
    WIFI,
    MOBILE,
    OTHER,
    NONE,
}

@Serializable
data class AppRule(
    val wifi: Boolean = false,
    val mobile: Boolean = false,
    val background: Boolean = false,
)

@Serializable
data class FirewallProfile(
    val name: String,
    val rules: Map<String, AppRule> = emptyMap(),
    /** Aplikasi yang baru dipasang langsung diblokir. */
    val blockNew: Boolean = false,
    /** Hanya aplikasi dalam [rules] yang boleh memakai internet. */
    val allowOnly: Boolean = false,
)

object FirewallRules {
    /** Paket aplikasi yang harus diblokir pada jenis jaringan [link]. */
    fun blocked(
        profile: FirewallProfile,
        link: Link,
        installed: Collection<String>,
        self: String,
        lockdown: Boolean,
        screenOn: Boolean = true,
    ): Set<String> {
        val others = installed.filter { it != self }
        if (lockdown) return others.toSet()
        fun marked(rule: AppRule): Boolean =
            when (link) {
                Link.WIFI -> rule.wifi
                Link.MOBILE -> rule.mobile
                else -> rule.wifi && rule.mobile
            }
        if (profile.allowOnly)
            return others.filterNot { p -> profile.rules[p]?.let(::marked) ?: false }.toSet()
        return others
            .filter { p ->
                val rule = profile.rules[p] ?: return@filter false
                marked(rule) || (rule.background && !screenOn)
            }
            .toSet()
    }
}
