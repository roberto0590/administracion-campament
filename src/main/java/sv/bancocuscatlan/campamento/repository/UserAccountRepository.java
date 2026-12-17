package sv.bancocuscatlan.campamento.repository;

import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Repository;
import software.amazon.awssdk.services.dynamodb.DynamoDbClient;
import software.amazon.awssdk.services.dynamodb.model.AttributeValue;
import software.amazon.awssdk.services.dynamodb.model.GetItemRequest;
import software.amazon.awssdk.services.dynamodb.model.PutItemRequest;
import software.amazon.awssdk.services.dynamodb.model.ScanRequest;
import software.amazon.awssdk.services.dynamodb.model.ScanResponse;
import sv.bancocuscatlan.campamento.config.DynamoDbProperties;
import sv.bancocuscatlan.campamento.exception.PersistenceException;
import sv.bancocuscatlan.campamento.model.UserAccount;

import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

@Slf4j
@Repository
@RequiredArgsConstructor
public class UserAccountRepository {

    private static final String ATTR_ID = "userId";
    private static final String ATTR_USERNAME = "username";
    private static final String ATTR_USERNAME_NORMALIZED = "usernameNormalized";
    private static final String ATTR_EMAIL = "email";
    private static final String ATTR_EMAIL_NORMALIZED = "emailNormalized";
    private static final String ATTR_ROLE = "role";
    private static final String ATTR_ACTIVE = "active";
    private static final String ATTR_UPDATED_AT = "updatedAt";
    private static final String ATTR_DATA = "data";

    private final DynamoDbClient dynamoDbClient;
    private final DynamoDbProperties properties;
    private final ObjectMapper objectMapper;

    private String tableName() {
        return properties.getTables().getUsers();
    }

    public UserAccount save(UserAccount user) {
        try {
            if (user.getCreatedAt() == null) {
                user.setCreatedAt(Instant.now());
            }
            user.setUpdatedAt(Instant.now());

            Map<String, AttributeValue> item = new HashMap<>();
            item.put(ATTR_ID, AttributeValue.builder().s(user.getUserId()).build());
            item.put(ATTR_USERNAME, AttributeValue.builder().s(user.getUsername()).build());
            item.put(ATTR_USERNAME_NORMALIZED, AttributeValue.builder().s(user.getUsernameNormalized()).build());
            item.put(ATTR_EMAIL, AttributeValue.builder().s(user.getEmail()).build());
            item.put(ATTR_EMAIL_NORMALIZED, AttributeValue.builder().s(user.getEmailNormalized()).build());
            item.put(ATTR_ROLE, AttributeValue.builder().s(user.getRole().name()).build());
            item.put(ATTR_ACTIVE, AttributeValue.builder().bool(Boolean.TRUE.equals(user.getActive())).build());
            item.put(ATTR_UPDATED_AT, AttributeValue.builder().s(user.getUpdatedAt().toString()).build());
            item.put(ATTR_DATA, AttributeValue.builder().s(objectMapper.writeValueAsString(user)).build());

            dynamoDbClient.putItem(PutItemRequest.builder().tableName(tableName()).item(item).build());
            return user;
        } catch (Exception e) {
            throw new PersistenceException("Error al guardar el usuario " + user.getUsername(), e);
        }
    }

    public Optional<UserAccount> findById(String userId) {
        try {
            var response = dynamoDbClient.getItem(GetItemRequest.builder()
                    .tableName(tableName())
                    .key(Map.of(ATTR_ID, AttributeValue.builder().s(userId).build()))
                    .build());
            if (response.item() == null || response.item().isEmpty()) {
                return Optional.empty();
            }
            return Optional.of(deserialize(response.item()));
        } catch (Exception e) {
            log.error("Error al obtener usuario {}", userId, e);
            return Optional.empty();
        }
    }

    public List<UserAccount> findAll() {
        try {
            ScanResponse response = dynamoDbClient.scan(ScanRequest.builder().tableName(tableName()).build());
            List<UserAccount> users = new ArrayList<>();
            for (Map<String, AttributeValue> item : response.items()) {
                users.add(deserialize(item));
            }
            return users;
        } catch (Exception e) {
            log.error("Error al listar usuarios", e);
            return List.of();
        }
    }

    public Optional<UserAccount> findByUsernameOrEmailNormalized(String normalized) {
        return findAll().stream()
                .filter(user -> normalized.equals(user.getUsernameNormalized()) || normalized.equals(user.getEmailNormalized()))
                .findFirst();
    }

    public Optional<UserAccount> findByUsernameNormalized(String normalized) {
        return findAll().stream().filter(user -> normalized.equals(user.getUsernameNormalized())).findFirst();
    }

    public Optional<UserAccount> findByEmailNormalized(String normalized) {
        return findAll().stream().filter(user -> normalized.equals(user.getEmailNormalized())).findFirst();
    }

    public void delete(String userId) {
        dynamoDbClient.deleteItem(builder -> builder
                .tableName(tableName())
                .key(Map.of(ATTR_ID, AttributeValue.builder().s(userId).build())));
    }

    private UserAccount deserialize(Map<String, AttributeValue> item) throws Exception {
        return objectMapper.readValue(item.get(ATTR_DATA).s(), UserAccount.class);
    }
}

