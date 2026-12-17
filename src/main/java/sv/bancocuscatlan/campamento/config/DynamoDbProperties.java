package sv.bancocuscatlan.campamento.config;

import lombok.Data;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.context.annotation.Configuration;

@Data
@Configuration
@ConfigurationProperties(prefix = "aws.dynamodb")
public class DynamoDbProperties {

    private String endpoint;
    private Tables tables = new Tables();

    @Data
    public static class Tables {
        private String users = "camp-users";
        private String commissions = "camp-commissions";
        private String financeMovements = "camp-finance-movements";
        private String registrations = "camp-registrations";
        private String tasks = "camp-tasks";
        private String notes = "camp-notes";
        private String meetings = "camp-meetings";
    }
}
