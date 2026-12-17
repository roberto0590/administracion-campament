package sv.bancocuscatlan.campamento.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import sv.bancocuscatlan.campamento.dto.CampTaskRequest;
import sv.bancocuscatlan.campamento.dto.CampTaskStatusUpdateRequest;
import sv.bancocuscatlan.campamento.exception.NotFoundException;
import sv.bancocuscatlan.campamento.model.CampTask;
import sv.bancocuscatlan.campamento.model.CampTaskPriority;
import sv.bancocuscatlan.campamento.model.CampTaskStatus;
import sv.bancocuscatlan.campamento.repository.CampTaskRepository;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class CampTaskService {

    private final CampTaskRepository campTaskRepository;
    private final CommissionService commissionService;

    public List<CampTask> listAll() {
        return campTaskRepository.findAll();
    }

    public List<CampTask> listByStatus(CampTaskStatus status) {
        return campTaskRepository.findAll().stream()
                .filter(t -> t.getStatus() == status)
                .collect(Collectors.toList());
    }

    public List<CampTask> listByCommission(String commissionId) {
        return campTaskRepository.findAll().stream()
                .filter(t -> commissionId.equals(t.getCommissionId()))
                .collect(Collectors.toList());
    }

    public List<CampTask> listPending() {
        return campTaskRepository.findAll().stream()
                .filter(t -> t.getStatus() == CampTaskStatus.PENDIENTE
                          || t.getStatus() == CampTaskStatus.EN_PROGRESO)
                .collect(Collectors.toList());
    }

    public CampTask getById(String taskId) {
        return findEntity(taskId);
    }

    public CampTask create(CampTaskRequest request, String createdByUserId, String createdByUsername) {
        if (request.getCommissionId() != null && !request.getCommissionId().isBlank()) {
            commissionService.findEntity(request.getCommissionId());
        }
        CampTask task = CampTask.builder()
                .taskId(UUID.randomUUID().toString())
                .title(request.getTitle().trim())
                .description(request.getDescription())
                .commissionId(request.getCommissionId())
                .assignedTo(request.getAssignedTo())
                .dueDate(request.getDueDate())
                .priority(request.getPriority() != null ? request.getPriority() : CampTaskPriority.MEDIA)
                .status(request.getStatus() != null ? request.getStatus() : CampTaskStatus.PENDIENTE)
                .notes(request.getNotes())
                .createdByUserId(createdByUserId)
                .createdBy(createdByUsername != null ? createdByUsername : "sistema")
                .updatedBy(createdByUsername != null ? createdByUsername : "sistema")
                .createdAt(Instant.now())
                .updatedAt(Instant.now())
                .build();
        return campTaskRepository.save(task);
    }

    public CampTask update(String taskId, CampTaskRequest request, String updatedByUsername) {
        CampTask existing = findEntity(taskId);
        if (request.getCommissionId() != null && !request.getCommissionId().isBlank()) {
            commissionService.findEntity(request.getCommissionId());
        }
        existing.setTitle(request.getTitle().trim());
        existing.setDescription(request.getDescription());
        existing.setCommissionId(request.getCommissionId());
        existing.setAssignedTo(request.getAssignedTo());
        existing.setDueDate(request.getDueDate());
        existing.setPriority(request.getPriority() != null ? request.getPriority() : existing.getPriority());
        existing.setStatus(request.getStatus() != null ? request.getStatus() : existing.getStatus());
        existing.setNotes(request.getNotes());
        existing.setUpdatedBy(updatedByUsername != null ? updatedByUsername : "sistema");
        existing.setUpdatedAt(Instant.now());
        return campTaskRepository.save(existing);
    }

    public CampTask updateStatus(String taskId, CampTaskStatusUpdateRequest request, String updatedByUsername) {
        CampTask existing = findEntity(taskId);
        existing.setStatus(request.getStatus());
        if (request.getNotes() != null) {
            existing.setNotes(request.getNotes());
        }
        existing.setUpdatedBy(updatedByUsername != null ? updatedByUsername : "sistema");
        existing.setUpdatedAt(Instant.now());
        return campTaskRepository.save(existing);
    }

    public void delete(String taskId) {
        findEntity(taskId);
        campTaskRepository.delete(taskId);
    }

    public CampTask findEntity(String taskId) {
        return campTaskRepository.findById(taskId)
                .orElseThrow(() -> new NotFoundException("Tarea no encontrada: " + taskId));
    }
}

