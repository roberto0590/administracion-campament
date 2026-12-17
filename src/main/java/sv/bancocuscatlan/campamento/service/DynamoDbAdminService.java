package sv.bancocuscatlan.campamento.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import software.amazon.awssdk.services.dynamodb.DynamoDbClient;
import software.amazon.awssdk.services.dynamodb.model.AttributeDefinition;
import software.amazon.awssdk.services.dynamodb.model.BillingMode;
import software.amazon.awssdk.services.dynamodb.model.CreateTableRequest;
import software.amazon.awssdk.services.dynamodb.model.DescribeTableResponse;
import software.amazon.awssdk.services.dynamodb.model.DynamoDbException;
import software.amazon.awssdk.services.dynamodb.model.KeySchemaElement;
import software.amazon.awssdk.services.dynamodb.model.KeyType;
import software.amazon.awssdk.services.dynamodb.model.ListTablesResponse;
import software.amazon.awssdk.services.dynamodb.model.ResourceInUseException;
import software.amazon.awssdk.services.dynamodb.model.ResourceNotFoundException;
import software.amazon.awssdk.services.dynamodb.model.ScalarAttributeType;
import sv.bancocuscatlan.campamento.config.DynamoDbProperties;
import sv.bancocuscatlan.campamento.model.FinanceMovement;
import sv.bancocuscatlan.campamento.model.FinanceMovementSubtype;
import sv.bancocuscatlan.campamento.model.FinanceMovementType;
import sv.bancocuscatlan.campamento.repository.FinanceMovementRepository;

import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Slf4j
@Service
@RequiredArgsConstructor
public class DynamoDbAdminService {

    private final DynamoDbClient dynamoDbClient;
    private final DynamoDbProperties dynamoDbProperties;
    private final FinanceMovementRepository financeMovementRepository;

    /* ══════════════════════════════════════════
       CREACIÓN DE TABLAS
       ══════════════════════════════════════════ */

    public Map<String, String> createAllTables() {
        Map<String, String> result = new LinkedHashMap<>();
        DynamoDbProperties.Tables tables = dynamoDbProperties.getTables();
        result.put(tables.getUsers(), createTable(tables.getUsers(), "userId"));
        result.put(tables.getCommissions(), createTable(tables.getCommissions(), "commissionId"));
        result.put(tables.getFinanceMovements(), createTable(tables.getFinanceMovements(), "movementId"));
        result.put(tables.getRegistrations(), createTable(tables.getRegistrations(), "registrationId"));
        result.put(tables.getTasks(), createTable(tables.getTasks(), "taskId"));
        result.put(tables.getNotes(), createTable(tables.getNotes(), "noteId"));
        result.put(tables.getMeetings(), createTable(tables.getMeetings(), "meetingId"));
        return result;
    }

    public String createTasksTable() {
        String tableName = dynamoDbProperties.getTables().getTasks();
        return createTable(tableName, "taskId");
    }

    public boolean tableExists(String tableName) {
        ListTablesResponse tables = dynamoDbClient.listTables();
        List<String> names = tables.tableNames();
        return names != null && names.contains(tableName);
    }

    private String createTable(String tableName, String pkName) {
        if (tableExists(tableName)) {
            log.info("DynamoDB: la tabla '{}' ya existe", tableName);
            return "ALREADY_EXISTS";
        }
        try {
            dynamoDbClient.createTable(CreateTableRequest.builder()
                    .tableName(tableName)
                    .billingMode(BillingMode.PAY_PER_REQUEST)
                    .attributeDefinitions(AttributeDefinition.builder()
                            .attributeName(pkName)
                            .attributeType(ScalarAttributeType.S)
                            .build())
                    .keySchema(KeySchemaElement.builder()
                            .attributeName(pkName)
                            .keyType(KeyType.HASH)
                            .build())
                    .build());
            dynamoDbClient.waiter().waitUntilTableExists(b -> b.tableName(tableName));
            log.info("DynamoDB: tabla '{}' creada correctamente", tableName);
            return "CREATED";
        } catch (ResourceInUseException e) {
            return "ALREADY_EXISTS";
        } catch (DynamoDbException e) {
            log.error("DynamoDB: error creando la tabla '{}': {}", tableName, e.getMessage());
            return "ERROR: " + e.getMessage();
        }
    }

    /* ══════════════════════════════════════════
       INFORMACIÓN DE ESQUEMA
       ══════════════════════════════════════════ */

    /**
     * Devuelve información sobre el diseño actual de las tablas DynamoDB y
     * explica por qué NO se requiere modificación de esquema para los nuevos
     * campos (subtype, registrationId) añadidos al modelo FinanceMovement.
     */
    public Map<String, Object> getSchemaInfo() {
        DynamoDbProperties.Tables tables = dynamoDbProperties.getTables();
        Map<String, Object> info = new LinkedHashMap<>();

        info.put("nota", "DynamoDB es una base de datos NoSQL sin esquema fijo. "
                + "Los campos nuevos (subtype, registrationId) se persisten automáticamente "
                + "dentro del atributo 'data' (JSON blob) en los registros nuevos. "
                + "Los registros existentes necesitan migración para asignar un valor "
                + "por defecto al campo subtype.");

        info.put("patron_de_persistencia", Map.of(
                "descripcion", "JSON blob + atributos proyectados",
                "atributo_principal", "data (JSON completo del objeto Java)",
                "atributos_indexados", List.of("movementId (PK)", "type", "subtype [NUEVO]",
                        "commissionId", "registrationId [NUEVO]", "movementDate", "updatedAt"),
                "requiere_alter_table", false,
                "requiere_migracion_datos", true
        ));

        List<Map<String, Object>> tableInfoList = new ArrayList<>();
        tableInfoList.add(describeTableInfo(tables.getUsers(), "userId",
                List.of("userId (PK)", "username", "email", "data")));
        tableInfoList.add(describeTableInfo(tables.getCommissions(), "commissionId",
                List.of("commissionId (PK)", "normalizedName", "data")));
        tableInfoList.add(describeTableInfo(tables.getFinanceMovements(), "movementId",
                List.of("movementId (PK)", "type", "subtype [NUEVO]", "commissionId",
                        "registrationId [NUEVO]", "movementDate", "updatedAt", "data")));
        tableInfoList.add(describeTableInfo(tables.getRegistrations(), "registrationId",
                List.of("registrationId (PK)", "fullNameNormalized", "emailNormalized",
                        "phoneNormalized", "data")));
        info.put("tablas", tableInfoList);

        info.put("campos_nuevos", List.of(
                Map.of("campo", "subtype", "tabla", tables.getFinanceMovements(),
                        "tipo_dynamo", "String", "valores_posibles",
                        List.of("INGRESO_INSCRIPCION", "INGRESO_DONACION", "INGRESO_OTRO",
                                "EGRESO_COMISION", "EGRESO_LUGAR", "EGRESO_OTRO"),
                        "accion_requerida", "Ejecutar POST /v1/admin/dynamodb/migrate/finance-subtype"),
                Map.of("campo", "registrationId", "tabla", tables.getFinanceMovements(),
                        "tipo_dynamo", "String", "descripcion",
                        "UUID del participante inscrito (solo para INGRESO_INSCRIPCION)",
                        "accion_requerida", "Ninguna — se asigna en nuevos registros automáticamente")
        ));

        info.put("timestamp", Instant.now().toString());
        return info;
    }

    private Map<String, Object> describeTableInfo(String tableName, String pk, List<String> atributos) {
        Map<String, Object> t = new LinkedHashMap<>();
        t.put("tabla", tableName);
        t.put("existe", tableExists(tableName));
        t.put("partition_key", pk);
        t.put("atributos_proyectados", atributos);
        if (tableExists(tableName)) {
            try {
                DescribeTableResponse desc = dynamoDbClient.describeTable(b -> b.tableName(tableName));
                t.put("estado", desc.table().tableStatusAsString());
                t.put("items_estimados", desc.table().itemCount());
            } catch (ResourceNotFoundException e) {
                t.put("estado", "NOT_FOUND");
            }
        } else {
            t.put("estado", "NO_EXISTE");
        }
        return t;
    }

    /* ══════════════════════════════════════════
       MIGRACIÓN DE DATOS
       ══════════════════════════════════════════ */

    /**
     * Migra los registros existentes de movimientos financieros que no tienen
     * el campo 'subtype'. Asigna el valor por defecto según el tipo principal:
     *  - INGRESO → INGRESO_OTRO
     *  - EGRESO  → EGRESO_OTRO
     *
     * Esta migración es idempotente: si se ejecuta nuevamente, solo procesa
     * los registros que aún no tienen subtype asignado.
     */
    public Map<String, Object> migrateFinanceSubtype() {
        log.info("Iniciando migración de campo 'subtype' en movimientos financieros");
        List<FinanceMovement> movements = financeMovementRepository.findAll();

        int total    = movements.size();
        int migrated = 0;
        int skipped  = 0;
        List<String> errors = new ArrayList<>();

        for (FinanceMovement m : movements) {
            if (m.getSubtype() != null) {
                skipped++;
                continue;
            }
            try {
                FinanceMovementSubtype defaultSubtype = m.getType() == FinanceMovementType.INGRESO
                        ? FinanceMovementSubtype.INGRESO_OTRO
                        : FinanceMovementSubtype.EGRESO_OTRO;
                m.setSubtype(defaultSubtype);
                financeMovementRepository.save(m);
                migrated++;
                log.debug("Migrado movimiento {} → subtype={}", m.getMovementId(), defaultSubtype);
            } catch (Exception e) {
                String errMsg = "Error en movimiento " + m.getMovementId() + ": " + e.getMessage();
                log.error(errMsg, e);
                errors.add(errMsg);
            }
        }

        log.info("Migración completada: total={}, migrados={}, omitidos={}, errores={}",
                total, migrated, skipped, errors.size());

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("status", errors.isEmpty() ? "OK" : "PARTIAL");
        result.put("descripcion", "Migración de campo 'subtype' en camp-finance-movements");
        result.put("total_registros", total);
        result.put("migrados", migrated);
        result.put("omitidos_ya_tenian_subtype", skipped);
        result.put("errores", errors);
        result.put("subtype_asignado_por_defecto", Map.of(
                "INGRESO", "INGRESO_OTRO",
                "EGRESO", "EGRESO_OTRO"
        ));
        result.put("timestamp", Instant.now().toString());
        return result;
    }
}
