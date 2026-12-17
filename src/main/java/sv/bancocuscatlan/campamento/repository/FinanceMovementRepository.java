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
import sv.bancocuscatlan.campamento.model.FinanceMovement;

import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

@Slf4j
@Repository
@RequiredArgsConstructor
public class FinanceMovementRepository {

    private static final String ATTR_ID = "movementId";
    private static final String ATTR_TYPE = "type";
    private static final String ATTR_SUBTYPE = "subtype";
    private static final String ATTR_COMMISSION_ID = "commissionId";
    private static final String ATTR_REGISTRATION_ID = "registrationId";
    private static final String ATTR_MOVEMENT_DATE = "movementDate";
    private static final String ATTR_UPDATED_AT = "updatedAt";
    private static final String ATTR_DATA = "data";

    private final DynamoDbClient dynamoDbClient;
    private final DynamoDbProperties properties;
    private final ObjectMapper objectMapper;

    private String tableName() {
        return properties.getTables().getFinanceMovements();
    }

    public FinanceMovement save(FinanceMovement movement) {
        try {
            if (movement.getCreatedAt() == null) {
                movement.setCreatedAt(Instant.now());
            }
            movement.setUpdatedAt(Instant.now());

            Map<String, AttributeValue> item = new HashMap<>();
            item.put(ATTR_ID, AttributeValue.builder().s(movement.getMovementId()).build());
            item.put(ATTR_TYPE, AttributeValue.builder().s(movement.getType().name()).build());
            if (movement.getSubtype() != null) {
                item.put(ATTR_SUBTYPE, AttributeValue.builder().s(movement.getSubtype().name()).build());
            }
            if (movement.getCommissionId() != null) {
                item.put(ATTR_COMMISSION_ID, AttributeValue.builder().s(movement.getCommissionId()).build());
            }
            if (movement.getRegistrationId() != null) {
                item.put(ATTR_REGISTRATION_ID, AttributeValue.builder().s(movement.getRegistrationId()).build());
            }
            if (movement.getMovementDate() != null) {
                item.put(ATTR_MOVEMENT_DATE, AttributeValue.builder().s(movement.getMovementDate().toString()).build());
            }
            item.put(ATTR_UPDATED_AT, AttributeValue.builder().s(movement.getUpdatedAt().toString()).build());
            item.put(ATTR_DATA, AttributeValue.builder().s(objectMapper.writeValueAsString(movement)).build());

            dynamoDbClient.putItem(PutItemRequest.builder().tableName(tableName()).item(item).build());
            return movement;
        } catch (Exception e) {
            throw new PersistenceException("Error al guardar el movimiento " + movement.getMovementId(), e);
        }
    }

    public Optional<FinanceMovement> findById(String movementId) {
        try {
            var response = dynamoDbClient.getItem(GetItemRequest.builder()
                    .tableName(tableName())
                    .key(Map.of(ATTR_ID, AttributeValue.builder().s(movementId).build()))
                    .build());
            if (response.item() == null || response.item().isEmpty()) {
                return Optional.empty();
            }
            return Optional.of(deserialize(response.item()));
        } catch (Exception e) {
            log.error("Error al obtener movimiento {}", movementId, e);
            return Optional.empty();
        }
    }

    public List<FinanceMovement> findAll() {
        try {
            ScanResponse response = dynamoDbClient.scan(ScanRequest.builder().tableName(tableName()).build());
            List<FinanceMovement> movements = new ArrayList<>();
            for (Map<String, AttributeValue> item : response.items()) {
                movements.add(deserialize(item));
            }
            return movements;
        } catch (Exception e) {
            log.error("Error al listar movimientos", e);
            return List.of();
        }
    }

    public void delete(String movementId) {
        dynamoDbClient.deleteItem(builder -> builder
                .tableName(tableName())
                .key(Map.of(ATTR_ID, AttributeValue.builder().s(movementId).build())));
    }

    private FinanceMovement deserialize(Map<String, AttributeValue> item) throws Exception {
        return objectMapper.readValue(item.get(ATTR_DATA).s(), FinanceMovement.class);
    }
}

