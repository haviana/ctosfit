package com.ctosfit.openapi

import org.hamcrest.Matchers.containsString
import org.hamcrest.Matchers.startsWith
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.http.MediaType
import org.springframework.test.context.ActiveProfiles
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.content
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.redirectedUrl
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.status

@AutoConfigureMockMvc
@ActiveProfiles("test")
@SpringBootTest(properties = ["ctosfit.openapi.enabled=true"])
class OpenApiDocumentationTest @Autowired constructor(
    private val mockMvc: MockMvc,
) {
    @Test
    fun openApiDocumentDescribesBearerAuthAndMainRoutes() {
        mockMvc.perform(get("/v3/api-docs").accept(MediaType.APPLICATION_JSON))
            .andExpect(status().isOk)
            .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
            .andExpect(jsonPath("$.openapi", startsWith("3.")))
            .andExpect(jsonPath("$.info.title").value("Ctosfit API"))
            .andExpect(jsonPath("$.components.securitySchemes.bearerAuth.type").value("http"))
            .andExpect(jsonPath("$.components.securitySchemes.bearerAuth.scheme").value("bearer"))
            .andExpect(jsonPath("$.components.securitySchemes.bearerAuth.bearerFormat").value("JWT"))
            .andExpect(jsonPath("$.security[0].bearerAuth").isArray)
            .andExpect(jsonPath("$.paths['/api/auth/login'].post.summary").value("Sign in with email and password"))
            .andExpect(jsonPath("$.paths['/api/auth/login'].post.tags[0]").value("Authentication"))
            .andExpect(jsonPath("$.paths['/api/auth/login'].post.security").isEmpty)
            .andExpect(jsonPath("$.paths['/api/invites/{token}'].get.security").isEmpty)
            .andExpect(jsonPath("$.paths['/api/auth/me'].get.summary").value("Read the authenticated account"))
            .andExpect(jsonPath("$.paths['/api/auth/me'].get.security").doesNotExist())
            .andExpect(jsonPath("$.paths['/api/coaches/workouts'].post.summary").value("Create a workout draft"))
            .andExpect(jsonPath("$.paths['/api/coaches/workouts'].post.tags[0]").value("Workouts"))
            .andExpect(jsonPath("$.paths['/api/athletes/results'].post.summary").value("Submit a typed workout result"))
            .andExpect(jsonPath("$.paths['/api/coaches/exercises'].get.tags[0]").value("Exercises"))
    }

    @Test
    fun openApiYamlAndSwaggerUiArePublic() {
        mockMvc.perform(get("/v3/api-docs.yaml"))
            .andExpect(status().isOk)
            .andExpect(content().string(containsString("openapi:")))
            .andExpect(content().string(containsString("bearerAuth")))

        mockMvc.perform(get("/swagger-ui.html"))
            .andExpect(status().is3xxRedirection)
            .andExpect(redirectedUrl("/swagger-ui/index.html"))

        mockMvc.perform(get("/swagger-ui/index.html"))
            .andExpect(status().isOk)
            .andExpect(content().string(containsString("Swagger UI")))

        mockMvc.perform(get("/swagger-ui/swagger-ui.css"))
            .andExpect(status().isOk)
    }
}
