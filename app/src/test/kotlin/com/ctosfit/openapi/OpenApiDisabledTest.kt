package com.ctosfit.openapi

import org.hamcrest.Matchers.containsString
import org.hamcrest.Matchers.not
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.security.core.authority.SimpleGrantedAuthority
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt
import org.springframework.test.context.ActiveProfiles
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.content
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.status

@AutoConfigureMockMvc
@ActiveProfiles("test")
@SpringBootTest
class OpenApiDisabledTest @Autowired constructor(
    private val mockMvc: MockMvc,
) {
    @Test
    fun documentAndUiAreDeniedForAnonymousAndAuthenticatedCalls() {
        listOf("/v3/api-docs", "/v3/api-docs.yaml", "/swagger-ui.html", "/swagger-ui/index.html").forEach { path ->
            mockMvc.perform(get(path))
                .andExpect(status().isForbidden)
                .andExpect(content().string(not(containsString("\"openapi\""))))
            mockMvc.perform(get(path).with(jwt().authorities(SimpleGrantedAuthority("BOX_OWNER"))))
                .andExpect(status().isForbidden)
                .andExpect(content().string(not(containsString("\"openapi\""))))
        }
    }
}
