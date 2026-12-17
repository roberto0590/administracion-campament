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
import sv.bancocuscatlan.campamento.model.CampNote;

import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

@Slf4j
@Repository
@RequiredArgsConstructor
public class CampNoteRepository {

    private static final String ATTR_ID          = "noteId";
    private static final String ATTR_MEETING_DATE = "meetingDate";
    private static final String ATTR_UPDATED_AT   = "updatedAt";
    private static final String ATTR_DATA         = "data";

    private final DynamoDbClient dynamoDbClient;
    private final DynamoDbProperties properties;
    private final ObjectMapper objectMapper;

    private String tableName() {
        return properties.getTables().getNotes();
    }

    public CampNote save(CampNote note) {
        try {
            if (note.getCreatedAt() == null) {
                note.setCreatedAt(Instant.now());
            }
            note.setUpdatedAt(Instant.now());

            Map<String, AttributeValue> item = new HashMap<>();
            item.put(ATTR_ID, AttributeValue.builder().s(note.getNoteId()).build());
            if (note.getMeetingDate() != null) {
                item.put(ATTR_MEETING_DATE, AttributeValue.builder().s(note.getMeetingDate().toString()).build());
            }
            item.put(ATTR_UPDATED_AT, AttributeValue.builder().s(note.getUpdatedAt().toString()).build());
            item.put(ATTR_DATA, AttributeValue.builder().s(objectMapper.writeValueAsString(note)).build());

            dynamoDbClient.putItem(PutItemRequest.builder().tableName(tableName()).item(item).build());
            return note;
        } catch (Exception e) {
            throw new PersistenceException("Error al guardar la nota " + note.getNoteId(), e);
        }
    }

    public Optional<CampNote> findById(String noteId) {
        try {
            var response = dynamoDbClient.getItem(GetItemRequest.builder()
                    .tableName(tableName())
                    .key(Map.of(ATTR_ID, AttributeValue.builder().s(noteId).build()))
                    .build());
            if (response.item() == null || response.item().isEmpty()) {
                return Optional.empty();
            }
            return Optional.of(deserialize(response.item()));
        } catch (Exception e) {
            log.error("Error al obtener nota {}", noteId, e);
            return Optional.empty();
        }
    }

    public List<CampNote> findAll() {
        try {
            ScanResponse response = dynamoDbClient.scan(ScanRequest.builder().tableName(tableName()).build());
            List<CampNote> notes = new ArrayList<>();
            for (Map<String, AttributeValue> item : response.items()) {
                notes.add(deserialize(item));
            }
            return notes;
        } catch (Exception e) {
            log.error("Error al listar notas", e);
            return List.of();
        }
    }

    public void delete(String noteId) {
        dynamoDbClient.deleteItem(builder -> builder
                .tableName(tableName())
                .key(Map.of(ATTR_ID, AttributeValue.builder().s(noteId).build())));
    }

    private CampNote deserialize(Map<String, AttributeValue> item) throws Exception {
        return objectMapper.readValue(item.get(ATTR_DATA).s(), CampNote.class);
    }
}

