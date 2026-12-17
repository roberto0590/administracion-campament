package sv.bancocuscatlan.campamento.repository;

import com.fasterxml.jackson.core.type.TypeReference;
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
import sv.bancocuscatlan.campamento.model.AttendeeRecord;
import sv.bancocuscatlan.campamento.model.PlanningMeeting;

import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

@Slf4j
@Repository
@RequiredArgsConstructor
public class PlanningMeetingRepository {

    private static final String ATTR_ID           = "meetingId";
    private static final String ATTR_MEETING_DATE  = "meetingDate";
    private static final String ATTR_STATUS        = "status";
    private static final String ATTR_UPDATED_AT    = "updatedAt";
    private static final String ATTR_DATA          = "data";
    /** Clave fija para almacenar la lista predefinida de asistentes */
    public  static final String DEFAULT_ATTENDEES_KEY = "__default_attendees__";

    private final DynamoDbClient dynamoDbClient;
    private final DynamoDbProperties properties;
    private final ObjectMapper objectMapper;

    private String tableName() {
        return properties.getTables().getMeetings();
    }

    public PlanningMeeting save(PlanningMeeting meeting) {
        try {
            if (meeting.getCreatedAt() == null) meeting.setCreatedAt(Instant.now());
            meeting.setUpdatedAt(Instant.now());

            Map<String, AttributeValue> item = new HashMap<>();
            item.put(ATTR_ID, AttributeValue.builder().s(meeting.getMeetingId()).build());
            if (meeting.getMeetingDate() != null) {
                item.put(ATTR_MEETING_DATE, AttributeValue.builder().s(meeting.getMeetingDate().toString()).build());
            }
            if (meeting.getStatus() != null) {
                item.put(ATTR_STATUS, AttributeValue.builder().s(meeting.getStatus().name()).build());
            }
            item.put(ATTR_UPDATED_AT, AttributeValue.builder().s(meeting.getUpdatedAt().toString()).build());
            item.put(ATTR_DATA, AttributeValue.builder().s(objectMapper.writeValueAsString(meeting)).build());

            dynamoDbClient.putItem(PutItemRequest.builder().tableName(tableName()).item(item).build());
            return meeting;
        } catch (Exception e) {
            throw new PersistenceException("Error al guardar la reunión " + meeting.getMeetingId(), e);
        }
    }

    public Optional<PlanningMeeting> findById(String meetingId) {
        try {
            var response = dynamoDbClient.getItem(GetItemRequest.builder()
                    .tableName(tableName())
                    .key(Map.of(ATTR_ID, AttributeValue.builder().s(meetingId).build()))
                    .build());
            if (response.item() == null || response.item().isEmpty()) return Optional.empty();
            return Optional.of(deserialize(response.item()));
        } catch (Exception e) {
            log.error("Error al obtener reunión {}", meetingId, e);
            return Optional.empty();
        }
    }

    public List<PlanningMeeting> findAll() {
        try {
            ScanResponse response = dynamoDbClient.scan(ScanRequest.builder().tableName(tableName()).build());
            List<PlanningMeeting> list = new ArrayList<>();
            for (Map<String, AttributeValue> item : response.items()) {
                // Omitir el registro especial de la lista predefinida
                AttributeValue idAttr = item.get(ATTR_ID);
                if (idAttr != null && DEFAULT_ATTENDEES_KEY.equals(idAttr.s())) continue;
                try {
                    list.add(deserialize(item));
                } catch (Exception e) {
                    log.warn("Item omitido por error de deserialización (meetingId={}): {}",
                            idAttr != null ? idAttr.s() : "?", e.getMessage());
                }
            }
            return list;
        } catch (Exception e) {
            log.error("Error al listar reuniones", e);
            return List.of();
        }
    }

    public void delete(String meetingId) {
        dynamoDbClient.deleteItem(b -> b
                .tableName(tableName())
                .key(Map.of(ATTR_ID, AttributeValue.builder().s(meetingId).build())));
    }

    private PlanningMeeting deserialize(Map<String, AttributeValue> item) throws Exception {
        return objectMapper.readValue(item.get(ATTR_DATA).s(), PlanningMeeting.class);
    }

    /* ── Lista predefinida de asistentes ── */

    public void saveDefaultAttendees(List<AttendeeRecord> attendees) {
        try {
            Map<String, AttributeValue> item = new HashMap<>();
            item.put(ATTR_ID, AttributeValue.builder().s(DEFAULT_ATTENDEES_KEY).build());
            item.put(ATTR_UPDATED_AT, AttributeValue.builder().s(Instant.now().toString()).build());
            item.put(ATTR_DATA, AttributeValue.builder().s(objectMapper.writeValueAsString(attendees)).build());
            dynamoDbClient.putItem(PutItemRequest.builder().tableName(tableName()).item(item).build());
        } catch (Exception e) {
            throw new PersistenceException("Error al guardar lista predefinida", e);
        }
    }

    public List<AttendeeRecord> getDefaultAttendees() {
        try {
            var response = dynamoDbClient.getItem(GetItemRequest.builder()
                    .tableName(tableName())
                    .key(Map.of(ATTR_ID, AttributeValue.builder().s(DEFAULT_ATTENDEES_KEY).build()))
                    .build());
            if (response.item() == null || response.item().isEmpty()) return List.of();
            AttributeValue dataAttr = response.item().get(ATTR_DATA);
            if (dataAttr == null) return List.of();
            return objectMapper.readValue(dataAttr.s(), new TypeReference<List<AttendeeRecord>>() {});
        } catch (Exception e) {
            log.error("Error al leer lista predefinida", e);
            return List.of();
        }
    }
}

