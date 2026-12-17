package sv.bancocuscatlan.campamento.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import sv.bancocuscatlan.campamento.service.DynamoDbAdminService;

import java.time.Instant;
import java.util.Map;

@RestController
@RequestMapping("/v1/admin/dynamodb")
@RequiredArgsConstructor
@Tag(name = "DynamoDB Admin", description = "Creación, verificación y migración de tablas DynamoDB")
public class DynamoDbAdminController {

    private final DynamoDbAdminService dynamoDbAdminService;

    // ─── Crear tablas ───────────────────────────────────────────────────────
    @PostMapping("/tables")
    @Operation(
        summary = "Crear todas las tablas DynamoDB requeridas",
        description = "Crea las 4 tablas del sistema si no existen. Operación idempotente."
    )
    public ResponseEntity<Map<String, Object>> createTables() {
        Map<String, String> result = dynamoDbAdminService.createAllTables();
        return ResponseEntity.ok(Map.of(
                "status", "OK",
                "tables", result,
                "timestamp", Instant.now().toString()));
    }

    // ─── Verificar tabla ─────────────────────────────────────────────────────
    @GetMapping("/tables/{tableName}/exists")
    @Operation(summary = "Verificar si una tabla existe")
    public ResponseEntity<Map<String, Object>> exists(@PathVariable String tableName) {
        return ResponseEntity.ok(Map.of(
                "table", tableName,
                "exists", dynamoDbAdminService.tableExists(tableName),
                "timestamp", Instant.now().toString()));
    }

    // ─── Información de esquema ───────────────────────────────────────────────
    @GetMapping("/schema/info")
    @Operation(
        summary = "Información del esquema de tablas DynamoDB",
        description = """
            Devuelve el diseño actual de cada tabla, sus atributos proyectados,
            los campos nuevos agregados recientemente y las acciones de migración
            necesarias. Explica por qué DynamoDB NO requiere ALTER TABLE.
            """
    )
    public ResponseEntity<Map<String, Object>> schemaInfo() {
        return ResponseEntity.ok(dynamoDbAdminService.getSchemaInfo());
    }

    // ─── Migración de subtype ─────────────────────────────────────────────────
    @PostMapping("/migrate/finance-subtype")
    @Operation(
        summary = "Migrar campo 'subtype' en movimientos financieros existentes",
        description = """
            Recorre todos los registros de la tabla camp-finance-movements y asigna
            el campo 'subtype' a los registros que aún no lo tienen:
              - INGRESO sin subtype → INGRESO_OTRO
              - EGRESO  sin subtype → EGRESO_OTRO
            
            Esta operación es IDEMPOTENTE: puede ejecutarse múltiples veces sin
            riesgo. Los registros que ya tienen 'subtype' asignado se omiten.
            
            IMPORTANTE: No requiere modificar el esquema de la tabla en DynamoDB.
            Los nuevos atributos se agregan directamente a cada item.
            """
    )
    public ResponseEntity<Map<String, Object>> migrateFinanceSubtype() {
        return ResponseEntity.ok(dynamoDbAdminService.migrateFinanceSubtype());
    }

    // ─── Crear tabla de Tareas ────────────────────────────────────────────────
    @PostMapping("/tables/tasks")
    @Operation(
        summary = "Crear tabla DynamoDB para tareas por comisión",
        description = """
            Crea la tabla 'camp-tasks' en DynamoDB con la clave primaria 'taskId'.
            
            Esquema de la tabla:
              - Partition Key: taskId (String)
              - Atributos proyectados: commissionId, status, dueDate, updatedAt, data
              - Atributo 'data': JSON blob con el objeto completo CampTask
            
            Operación IDEMPOTENTE: si la tabla ya existe devuelve ALREADY_EXISTS.
            
            Endpoints disponibles tras crear la tabla:
              GET    /v1/campamento/tasks                      → listar todas
              GET    /v1/campamento/tasks?status=PENDIENTE     → filtrar por estado
              GET    /v1/campamento/tasks/pending              → pendientes + en progreso
              GET    /v1/campamento/tasks/by-commission/{id}   → por comisión
              GET    /v1/campamento/tasks/{taskId}             → detalle
              POST   /v1/campamento/tasks                      → crear
              PUT    /v1/campamento/tasks/{taskId}             → actualizar
              PATCH  /v1/campamento/tasks/{taskId}/status      → cambiar estado
              DELETE /v1/campamento/tasks/{taskId}             → eliminar
            """
    )
    public ResponseEntity<Map<String, Object>> createTasksTable() {
        String result = dynamoDbAdminService.createTasksTable();
        return ResponseEntity.ok(Map.of(
                "status", result.startsWith("ERROR") ? "ERROR" : "OK",
                "table", dynamoDbAdminService.tableExists("camp-tasks") ? "camp-tasks" : "pending",
                "result", result,
                "timestamp", Instant.now().toString()));
    }
}
