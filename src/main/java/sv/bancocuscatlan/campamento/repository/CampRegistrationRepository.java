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
import sv.bancocuscatlan.campamento.model.CampRegistration;

import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

@Slf4j
@Repository
@RequiredArgsConstructor
public class CampRegistrationRepository {

    private static final String ATTR_ID = "registrationId";
    private static final String ATTR_FULL_NAME = "fullName";
    private static final String ATTR_FULL_NAME_NORMALIZED = "fullNameNormalized";
    private static final String ATTR_EMAIL_NORMALIZED = "emailNormalized";
    private static final String ATTR_PHONE_NORMALIZED = "phoneNormalized";
    private static final String ATTR_STATUS = "status";
    private static final String ATTR_REGISTRATION_DATE = "registrationDate";
    private static final String ATTR_COMMISSION_ID = "commissionId";
    private static final String ATTR_UPDATED_AT = "updatedAt";
    private static final String ATTR_DATA = "data";

    private final DynamoDbClient dynamoDbClient;
    private final DynamoDbProperties properties;
    private final ObjectMapper objectMapper;

    private String tableName() {
        return properties.getTables().getRegistrations();
    }

    public CampRegistration save(CampRegistration registration) {
        try {
            if (registration.getCreatedAt() == null) {
                registration.setCreatedAt(Instant.now());
            }
            registration.setUpdatedAt(Instant.now());

            Map<String, AttributeValue> item = new HashMap<>();
            item.put(ATTR_ID, AttributeValue.builder().s(registration.getRegistrationId()).build());
            item.put(ATTR_FULL_NAME, AttributeValue.builder().s(registration.getFullName()).build());
            item.put(ATTR_FULL_NAME_NORMALIZED, AttributeValue.builder().s(registration.getFullNameNormalized()).build());
            if (registration.getEmailNormalized() != null) {
                item.put(ATTR_EMAIL_NORMALIZED, AttributeValue.builder().s(registration.getEmailNormalized()).build());
            }
            item.put(ATTR_PHONE_NORMALIZED, AttributeValue.builder().s(registration.getPhoneNormalized()).build());
            item.put(ATTR_STATUS, AttributeValue.builder().s(registration.getStatus().name()).build());
            if (registration.getRegistrationDate() != null) {
                item.put(ATTR_REGISTRATION_DATE, AttributeValue.builder().s(registration.getRegistrationDate().toString()).build());
            }
            if (registration.getCommissionId() != null) {
                item.put(ATTR_COMMISSION_ID, AttributeValue.builder().s(registration.getCommissionId()).build());
            }
            item.put(ATTR_UPDATED_AT, AttributeValue.builder().s(registration.getUpdatedAt().toString()).build());
            item.put(ATTR_DATA, AttributeValue.builder().s(objectMapper.writeValueAsString(registration)).build());

            dynamoDbClient.putItem(PutItemRequest.builder().tableName(tableName()).item(item).build());
            return registration;
        } catch (Exception e) {
            throw new PersistenceException("Error al guardar la inscripción " + registration.getRegistrationId(), e);
        }
    }

    public Optional<CampRegistration> findById(String registrationId) {
        try {
            var response = dynamoDbClient.getItem(GetItemRequest.builder()
                    .tableName(tableName())
                    .key(Map.of(ATTR_ID, AttributeValue.builder().s(registrationId).build()))
                    .build());
            if (response.item() == null || response.item().isEmpty()) {
                return Optional.empty();
            }
            return Optional.of(deserialize(response.item()));
        } catch (Exception e) {
            log.error("Error al obtener inscripción {}", registrationId, e);
            return Optional.empty();
        }
    }

    public List<CampRegistration> findAll() {
        try {
            ScanResponse response = dynamoDbClient.scan(ScanRequest.builder().tableName(tableName()).build());
            List<CampRegistration> registrations = new ArrayList<>();
            for (Map<String, AttributeValue> item : response.items()) {
                registrations.add(deserialize(item));
            }
            return registrations;
        } catch (Exception e) {
            log.error("Error al listar inscripciones", e);
            return List.of();
        }
    }

    public void delete(String registrationId) {
        dynamoDbClient.deleteItem(builder -> builder
                .tableName(tableName())
                .key(Map.of(ATTR_ID, AttributeValue.builder().s(registrationId).build())));
    }

    private CampRegistration deserialize(Map<String, AttributeValue> item) throws Exception {
        return objectMapper.readValue(item.get(ATTR_DATA).s(), CampRegistration.class);
    }
}

