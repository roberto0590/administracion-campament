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
import sv.bancocuscatlan.campamento.model.CampTask;

import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

@Slf4j
@Repository
@RequiredArgsConstructor
public class CampTaskRepository {

    private static final String ATTR_ID           = "taskId";
    private static final String ATTR_COMMISSION_ID = "commissionId";
    private static final String ATTR_STATUS        = "status";
    private static final String ATTR_DUE_DATE      = "dueDate";
    private static final String ATTR_UPDATED_AT    = "updatedAt";
    private static final String ATTR_DATA          = "data";

    private final DynamoDbClient dynamoDbClient;
    private final DynamoDbProperties properties;
    private final ObjectMapper objectMapper;

    private String tableName() {
        return properties.getTables().getTasks();
    }

    public CampTask save(CampTask task) {
        try {
            if (task.getCreatedAt() == null) {
                task.setCreatedAt(Instant.now());
            }
            task.setUpdatedAt(Instant.now());

            Map<String, AttributeValue> item = new HashMap<>();
            item.put(ATTR_ID, AttributeValue.builder().s(task.getTaskId()).build());
            if (task.getCommissionId() != null) {
                item.put(ATTR_COMMISSION_ID, AttributeValue.builder().s(task.getCommissionId()).build());
            }
            item.put(ATTR_STATUS, AttributeValue.builder().s(task.getStatus().name()).build());
            if (task.getDueDate() != null) {
                item.put(ATTR_DUE_DATE, AttributeValue.builder().s(task.getDueDate().toString()).build());
            }
            item.put(ATTR_UPDATED_AT, AttributeValue.builder().s(task.getUpdatedAt().toString()).build());
            item.put(ATTR_DATA, AttributeValue.builder().s(objectMapper.writeValueAsString(task)).build());

            dynamoDbClient.putItem(PutItemRequest.builder().tableName(tableName()).item(item).build());
            return task;
        } catch (Exception e) {
            throw new PersistenceException("Error al guardar la tarea " + task.getTaskId(), e);
        }
    }

    public Optional<CampTask> findById(String taskId) {
        try {
            var response = dynamoDbClient.getItem(GetItemRequest.builder()
                    .tableName(tableName())
                    .key(Map.of(ATTR_ID, AttributeValue.builder().s(taskId).build()))
                    .build());
            if (response.item() == null || response.item().isEmpty()) {
                return Optional.empty();
            }
            return Optional.of(deserialize(response.item()));
        } catch (Exception e) {
            log.error("Error al obtener tarea {}", taskId, e);
            return Optional.empty();
        }
    }

    public List<CampTask> findAll() {
        try {
            ScanResponse response = dynamoDbClient.scan(ScanRequest.builder().tableName(tableName()).build());
            List<CampTask> tasks = new ArrayList<>();
            for (Map<String, AttributeValue> item : response.items()) {
                tasks.add(deserialize(item));
            }
            return tasks;
        } catch (Exception e) {
            log.error("Error al listar tareas", e);
            return List.of();
        }
    }

    public void delete(String taskId) {
        dynamoDbClient.deleteItem(builder -> builder
                .tableName(tableName())
                .key(Map.of(ATTR_ID, AttributeValue.builder().s(taskId).build())));
    }

    private CampTask deserialize(Map<String, AttributeValue> item) throws Exception {
        return objectMapper.readValue(item.get(ATTR_DATA).s(), CampTask.class);
    }
}

