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
import sv.bancocuscatlan.campamento.model.CampCommission;

import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

@Slf4j
@Repository
@RequiredArgsConstructor
public class CampCommissionRepository {

    private static final String ATTR_ID = "commissionId";
    private static final String ATTR_NAME = "name";
    private static final String ATTR_NORMALIZED_NAME = "normalizedName";
    private static final String ATTR_ACTIVE = "active";
    private static final String ATTR_UPDATED_AT = "updatedAt";
    private static final String ATTR_DATA = "data";

    private final DynamoDbClient dynamoDbClient;
    private final DynamoDbProperties properties;
    private final ObjectMapper objectMapper;

    private String tableName() {
        return properties.getTables().getCommissions();
    }

    public CampCommission save(CampCommission commission) {
        try {
            if (commission.getCreatedAt() == null) {
                commission.setCreatedAt(Instant.now());
            }
            commission.setUpdatedAt(Instant.now());

            Map<String, AttributeValue> item = new HashMap<>();
            item.put(ATTR_ID, AttributeValue.builder().s(commission.getCommissionId()).build());
            item.put(ATTR_NAME, AttributeValue.builder().s(commission.getName()).build());
            item.put(ATTR_NORMALIZED_NAME, AttributeValue.builder().s(commission.getNormalizedName()).build());
            item.put(ATTR_ACTIVE, AttributeValue.builder().bool(Boolean.TRUE.equals(commission.getActive())).build());
            item.put(ATTR_UPDATED_AT, AttributeValue.builder().s(commission.getUpdatedAt().toString()).build());
            item.put(ATTR_DATA, AttributeValue.builder().s(objectMapper.writeValueAsString(commission)).build());

            dynamoDbClient.putItem(PutItemRequest.builder().tableName(tableName()).item(item).build());
            return commission;
        } catch (Exception e) {
            throw new PersistenceException("Error al guardar la comisión " + commission.getName(), e);
        }
    }

    public Optional<CampCommission> findById(String commissionId) {
        try {
            var response = dynamoDbClient.getItem(GetItemRequest.builder()
                    .tableName(tableName())
                    .key(Map.of(ATTR_ID, AttributeValue.builder().s(commissionId).build()))
                    .build());
            if (response.item() == null || response.item().isEmpty()) {
                return Optional.empty();
            }
            return Optional.of(deserialize(response.item()));
        } catch (Exception e) {
            log.error("Error al obtener comisión {}", commissionId, e);
            return Optional.empty();
        }
    }

    public List<CampCommission> findAll() {
        try {
            ScanResponse response = dynamoDbClient.scan(ScanRequest.builder().tableName(tableName()).build());
            List<CampCommission> commissions = new ArrayList<>();
            for (Map<String, AttributeValue> item : response.items()) {
                commissions.add(deserialize(item));
            }
            return commissions;
        } catch (Exception e) {
            log.error("Error al listar comisiones", e);
            return List.of();
        }
    }

    public Optional<CampCommission> findByNormalizedName(String normalizedName) {
        return findAll().stream().filter(commission -> normalizedName.equals(commission.getNormalizedName())).findFirst();
    }

    public void delete(String commissionId) {
        dynamoDbClient.deleteItem(builder -> builder
                .tableName(tableName())
                .key(Map.of(ATTR_ID, AttributeValue.builder().s(commissionId).build())));
    }

    private CampCommission deserialize(Map<String, AttributeValue> item) throws Exception {
        return objectMapper.readValue(item.get(ATTR_DATA).s(), CampCommission.class);
    }
}

