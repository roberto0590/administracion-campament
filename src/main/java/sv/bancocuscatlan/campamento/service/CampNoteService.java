package sv.bancocuscatlan.campamento.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import sv.bancocuscatlan.campamento.dto.CampNoteRequest;
import sv.bancocuscatlan.campamento.exception.NotFoundException;
import sv.bancocuscatlan.campamento.model.CampNote;
import sv.bancocuscatlan.campamento.repository.CampNoteRepository;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class CampNoteService {

    private static final String DEFAULT_COLOR = "#fef08a"; // amarillo por defecto

    private final CampNoteRepository campNoteRepository;

    public List<CampNote> listAll() {
        return campNoteRepository.findAll().stream()
                .sorted((a, b) -> {
                    if (a.getMeetingDate() == null) return 1;
                    if (b.getMeetingDate() == null) return -1;
                    return a.getMeetingDate().compareTo(b.getMeetingDate());
                })
                .collect(Collectors.toList());
    }

    public List<CampNote> listByMeetingDate(LocalDate meetingDate) {
        return campNoteRepository.findAll().stream()
                .filter(n -> meetingDate.equals(n.getMeetingDate()))
                .collect(Collectors.toList());
    }

    public CampNote getById(String noteId) {
        return findEntity(noteId);
    }

    public CampNote create(CampNoteRequest request, String createdBy) {
        CampNote note = CampNote.builder()
                .noteId(UUID.randomUUID().toString())
                .title(request.getTitle().trim())
                .content(request.getContent() != null ? request.getContent().trim() : "")
                .meetingDate(request.getMeetingDate())
                .color(request.getColor() != null && !request.getColor().isBlank()
                        ? request.getColor() : DEFAULT_COLOR)
                .createdBy(createdBy != null ? createdBy : "sistema")
                .updatedBy(createdBy != null ? createdBy : "sistema")
                .createdAt(Instant.now())
                .updatedAt(Instant.now())
                .build();
        return campNoteRepository.save(note);
    }

    public CampNote update(String noteId, CampNoteRequest request, String updatedBy) {
        CampNote existing = findEntity(noteId);
        existing.setTitle(request.getTitle().trim());
        existing.setContent(request.getContent() != null ? request.getContent().trim() : "");
        existing.setMeetingDate(request.getMeetingDate());
        existing.setColor(request.getColor() != null && !request.getColor().isBlank()
                ? request.getColor() : existing.getColor());
        existing.setUpdatedBy(updatedBy != null ? updatedBy : "sistema");
        existing.setUpdatedAt(Instant.now());
        return campNoteRepository.save(existing);
    }

    public void delete(String noteId) {
        findEntity(noteId);
        campNoteRepository.delete(noteId);
    }

    public CampNote findEntity(String noteId) {
        return campNoteRepository.findById(noteId)
                .orElseThrow(() -> new NotFoundException("Nota no encontrada: " + noteId));
    }
}

