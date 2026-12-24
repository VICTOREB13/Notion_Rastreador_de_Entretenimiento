package sync

import "github.com/VICTOREB13/Notion_Rastreador_de_Entretenimiento/services/daemon/internal/domain"

// Tabla única SSoT de alias de propiedades de Notion consumida por todo internal/features/sync.
var (
	titleAliases = []string{
		"Título", "Titulo", "Title", "Name", "Nombre", "Película", "Pelicula", "Juego", "Videojuego",
	}
	reviewAliases = []string{
		"Mi Resumen", "Resumen", "Resumen Personal", "Summary",
		"Opinión", "Mi Opinión", "Reseña", "Review", "Crítica",
		"Comentario", "Comentarios", "Observaciones",
		"Notas", "Notas rápidas", "Diario", "Reflexión", "Veredicto",
	}
	movieOverviewAliases = []string{
		"Sinopsis", "Overview", "Plot", "Descripción", "Descripcion",
	}
	genreAliases = []string{
		"Géneros", "Generos", "Genres", "Género", "Genero", "Genre",
	}
	coverAliases = domain.CoverAliases
	linkAliases  = []string{
		"Enlace", "Link", "URL", "Wikipedia", "Wiki",
	}
	ratingAliases = []string{
		"Calificación", "Rating", "Valoración", "Mi Calificación",
		"Evaluación", "Puntaje", "Stars",
		"Calificación Personal", "Puntuación", "Nota", "Score", "Estrellas",
	}
	playtimeAliases = []string{
		"Horas Jugadas", "Horas", "Playtime", "Tiempo jugado", "Hours", "Hours Played",
	}
	steamIDAliases = []string{
		"Steam ID", "Steam App ID", "SteamId", "AppId",
	}
	statusAliases    = []string{"Estado", "Status"}
	platformAliases  = []string{"Plataforma", "Platform"}
	startDateAliases = []string{
		"Fecha de Inicio", "Start Date",
	}
	yearAliases     = []string{"Año", "Year"}
	hltbMainAliases = []string{"HLTB Principal", "HLTB Main"}
	hltbCompAliases = []string{"HLTB Completista", "HLTB 100%"}
	gameDateAliases = []string{
		"Fecha de Culminación (primera campaña)", "Fecha de Culminación",
		"Fecha de Finalización", "Fecha de Término", "Fecha de Completado",
		"Completion Date", "Completed At", "Fecha Fin", "Culminado",
	}
	movieDateAliases = []string{
		"Fecha de Visualización", "Fecha de Culminación", "Fecha de Finalización",
		"Watched Date", "Fecha", "Completion Date", "Fecha Fin", "Vista en",
	}
)
