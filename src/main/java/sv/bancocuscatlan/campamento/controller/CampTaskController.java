package sv.bancocuscatlan.campamento.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import sv.bancocuscatlan.campamento.dto.CampTaskRequest;
import sv.bancocuscatlan.campamento.dto.CampTaskStatusUpdateRequest;
import sv.bancocuscatlan.campamento.model.CampTask;
import sv.bancocuscatlan.campamento.model.CampTaskStatus;
import sv.bancocuscatlan.campamento.model.UserRole;
import sv.bancocuscatlan.campamento.security.AuthenticatedUser;
import sv.bancocuscatlan.campamento.security.CampSecurity;
import sv.bancocuscatlan.campamento.service.CampTaskService;

import java.util.List;

@RestController
@RequestMapping("/v1/campamento/tasks")
@RequiredArgsConstructor
@Tag(name = "Tareas", description = "Gestión de tareas por comisión con fechas de entrega")
public class CampTaskController {

    private final CampTaskService campTaskService;

    @GetMapping
    @Operation(summary = "Listar todas las tareas",
               description = "Filtra opcionalmente por status (?status=PENDIENTE|EN_PROGRESO|COMPLETADA|CANCELADA)")
    public ResponseEntity<List<CampTask>> listAll(
            @RequestParam(required = false) CampTaskStatus status) {
        List<CampTask> result = status != null
                ? campTaskService.listByStatus(status)
                : campTaskService.listAll();
        return ResponseEntity.ok(result);
    }

    @GetMapping("/pending")
    @Operation(summary = "Tareas pendientes / en progreso (todas las comisiones)")
    public ResponseEntity<List<CampTask>> listPending() {
        return ResponseEntity.ok(campTaskService.listPending());
    }

    @GetMapping("/by-commission/{commissionId}")
    @Operation(summary = "Listar tareas de una comisión específica")
    public ResponseEntity<List<CampTask>> listByCommission(
            @PathVariable String commissionId,
            HttpServletRequest request) throws Exception {
        CampSecurity.requireAuthenticated(request);
        return ResponseEntity.ok(campTaskService.listByCommission(commissionId));
    }

    @GetMapping("/{taskId}")
    @Operation(summary = "Obtener tarea por ID")
    public ResponseEntity<CampTask> getById(@PathVariable String taskId) {
        return ResponseEntity.ok(campTaskService.getById(taskId));
    }

    @PostMapping
    @Operation(summary = "Crear nueva tarea")
    public ResponseEntity<CampTask> create(
            @RequestBody CampTaskRequest body,
            HttpServletRequest request) throws Exception {
        AuthenticatedUser user = CampSecurity.requireAnyRole(request, UserRole.ADMIN, UserRole.TREASURER, UserRole.REGISTRAR);
        return ResponseEntity.status(HttpStatus.CREATED).body(campTaskService.create(body, user.getUserId(), user.getUsername()));
    }

    @PutMapping("/{taskId}")
    @Operation(summary = "Actualizar tarea completa")
    public ResponseEntity<CampTask> update(
            @PathVariable String taskId,
            @RequestBody CampTaskRequest body,
            HttpServletRequest request) throws Exception {
        AuthenticatedUser user = CampSecurity.requireAnyRole(request, UserRole.ADMIN, UserRole.TREASURER, UserRole.REGISTRAR);
        return ResponseEntity.ok(campTaskService.update(taskId, body, user.getUsername()));
    }

    @PatchMapping("/{taskId}/status")
    @Operation(summary = "Actualizar solo el estado de una tarea")
    public ResponseEntity<CampTask> updateStatus(
            @PathVariable String taskId,
            @RequestBody CampTaskStatusUpdateRequest body,
            HttpServletRequest request) throws Exception {
        AuthenticatedUser user = CampSecurity.requireAnyRole(request, UserRole.ADMIN, UserRole.TREASURER, UserRole.REGISTRAR);
        return ResponseEntity.ok(campTaskService.updateStatus(taskId, body, user.getUsername()));
    }

    @DeleteMapping("/{taskId}")
    @Operation(summary = "Eliminar tarea")
    public ResponseEntity<Void> delete(
            @PathVariable String taskId,
            HttpServletRequest request) throws Exception {
        CampSecurity.requireAnyRole(request, UserRole.ADMIN, UserRole.TREASURER);
        campTaskService.delete(taskId);
        return ResponseEntity.noContent().build();
    }
}
