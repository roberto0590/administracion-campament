package sv.bancocuscatlan.campamento.config;

import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Contact;
import io.swagger.v3.oas.models.info.Info;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class OpenApiConfig {

    @Bean
    public OpenAPI campamentoOpenApi() {
        return new OpenAPI().info(new Info()
                .title("Administración de Campamento")
                .description("Proyecto independiente para gestión de usuarios, comisiones, finanzas e inscripciones del campamento.")
                .version("1.0.0")
                .contact(new Contact().name("Equipo de Arquitectura IA").email("soporte@bancocuscatlan.com")));
    }
}

