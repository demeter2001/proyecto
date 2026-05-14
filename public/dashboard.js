// dashboard.js (Frontend)

// URL base de tu backend. Es relativa porque el backend sirve el frontend.
const BACKEND_URL = ''; // Vacío para rutas relativas al mismo origen

document.addEventListener('DOMContentLoaded', () => {
    const fileInput = document.getElementById('fileInput');
    const uploadButton = document.getElementById('uploadButton');
    const fileList = document.getElementById('fileList');
    const uploadStatus = document.getElementById('uploadStatus');

    const currentMonthYear = document.getElementById('currentMonthYear');
    const prevMonthButton = document.getElementById('prevMonth');
    const nextMonthButton = document.getElementById('nextMonth');
    const calendarDays = document.getElementById('calendarDays');
    const eventList = document.getElementById('eventList');
    const addEventButton = document.getElementById('addEventButton');

    const eventModal = document.getElementById('eventModal');
    const eventModalTitle = document.getElementById('eventModalTitle');
    const eventForm = document.getElementById('eventForm');
    const eventTitleInput = document.getElementById('eventTitle');
    const eventDateInput = document.getElementById('eventDate');
    const eventDescriptionInput = document.getElementById('eventDescription');
    const saveEventButton = document.getElementById('saveEventButton');
    const cancelEventButton = document.getElementById('cancelEventButton');
    const eventModalMessageBox = document.getElementById('eventModalMessageBox');

    const fileModal = document.getElementById('fileModal');
    const fileModalTitle = document.getElementById('fileModalTitle');
    const fileModalContent = document.getElementById('fileModalContent');
    const editFileForm = document.getElementById('editFileForm');
    const editFileNameInput = document.getElementById('editFileName');
    const editFileDescriptionInput = document.getElementById('editFileDescription');
    const viewFileButton = document.getElementById('viewFileButton');
    const editMetadataButton = document.getElementById('editMetadataButton');
    const deleteFileButton = document.getElementById('deleteFileButton');
    const closeFileModalButton = document.getElementById('closeFileModalButton');
    const fileModalMessageBox = document.getElementById('fileModalMessageBox');

    const messageBox = document.getElementById('messageBox'); // Mensaje general de la página
    const userNameDisplay = document.getElementById('userNameDisplay'); // Para mostrar el nombre del usuario
    const logoutButton = document.getElementById('logoutButton');

    // Modal de confirmación genérico
    const confirmationModal = document.getElementById('confirmationModal');
    const confirmationMessage = document.getElementById('confirmationMessage');
    const confirmYesButton = document.getElementById('confirmYes');
    const confirmNoButton = document.getElementById('confirmNo');

    let currentMonth = new Date().getMonth();
    let currentYear = new Date().getFullYear();
    let selectedEventId = null; // Para editar eventos
    let selectedFileId = null; // Para ver/editar/eliminar archivos

    // Función para mostrar mensajes en un elemento específico
    function showMessage(element, message, type, duration = 5000) {
        element.textContent = message;
        element.className = `mt-4 p-3 text-sm text-center rounded-lg ${type === 'success' ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`;
        element.classList.remove('hidden');
        if (duration > 0) {
            setTimeout(() => {
                element.classList.add('hidden');
            }, duration);
        }
    }

    // Función para mostrar el modal de confirmación
    function showConfirmationModal(message) {
        return new Promise((resolve) => {
            confirmationMessage.textContent = message;
            confirmationModal.classList.remove('hidden');

            const handleYes = () => {
                confirmationModal.classList.add('hidden');
                confirmYesButton.removeEventListener('click', handleYes);
                confirmNoButton.removeEventListener('click', handleNo);
                resolve(true);
            };

            const handleNo = () => {
                confirmationModal.classList.add('hidden');
                confirmYesButton.removeEventListener('click', handleYes);
                confirmNoButton.removeEventListener('click', handleNo);
                resolve(false);
            };

            confirmYesButton.addEventListener('click', handleYes);
            confirmNoButton.addEventListener('click', handleNo);
        });
    }

    // --- Gestión de Autenticación Local ---
    let sessionToken = localStorage.getItem('sessionToken');
    let currentUsername = localStorage.getItem('username');

    // Verificar si hay un token de sesión. Si no, redirigir al login.
    if (!sessionToken) {
        window.location.href = 'login.html';
        return; // Detener la ejecución del script si no hay sesión
    } else {
        if (userNameDisplay && currentUsername) {
            userNameDisplay.textContent = `¡Hola, ${currentUsername}!`;
        }
        // Cargar datos después de verificar la sesión
        loadFiles();
        renderCalendar();
        loadEvents();
    }

    // Manejar el cierre de sesión
    if (logoutButton) {
        logoutButton.addEventListener('click', async () => {
            try {
                const response = await fetch(`${BACKEND_URL}/api/auth/logout`, {
                    method: 'POST',
                    headers: {
                        'Authorization': `Bearer ${sessionToken}`
                    }
                });

                if (response.ok) {
                    localStorage.removeItem('sessionToken');
                    localStorage.removeItem('username');
                    window.location.href = 'login.html';
                } else {
                    const data = await response.json();
                    showMessage(messageBox, data.message || 'Error al cerrar sesión.', 'error');
                }
            } catch (error) {
                console.error('Error de red al cerrar sesión:', error);
                showMessage(messageBox, 'Error de conexión al servidor al cerrar sesión.', 'error');
                // Aunque haya error de red, limpiar sesión localmente para evitar bucles
                localStorage.removeItem('sessionToken');
                localStorage.removeItem('username');
                window.location.href = 'login.html';
            }
        });
    }

    // --- Funciones de Gestión de Archivos ---

    // Función para cargar y mostrar archivos
    async function loadFiles() {
        try {
            const response = await fetch(`${BACKEND_URL}/api/files`, {
                headers: {
                    'Authorization': `Bearer ${sessionToken}`
                }
            });
            const data = await response.json();

            if (response.ok) {
                fileList.innerHTML = ''; // Limpiar lista actual
                if (data.files && data.files.length > 0) {
                    data.files.forEach(file => {
                        const listItem = document.createElement('li');
                        listItem.className = 'p-4 bg-gray-50 rounded-lg shadow-sm flex items-center justify-between';
                        listItem.innerHTML = `
                            <span>${file.nombre_archivo}</span>
                            <div class="space-x-2">
                                <button data-file-id="${file.id}" data-action="view" class="text-blue-600 hover:text-blue-800 text-sm font-medium">Ver/Editar</button>
                                <button data-file-id="${file.id}" data-action="delete" class="text-red-600 hover:text-red-800 text-sm font-medium">Eliminar</button>
                            </div>
                        `;
                        fileList.appendChild(listItem);
                    });
                } else {
                    fileList.innerHTML = '<li class="p-4 bg-gray-50 rounded-lg shadow-sm text-gray-500 text-center">No hay archivos subidos.</li>';
                }
            } else {
                console.error('Error al cargar archivos:', data.message);
                showMessage(uploadStatus, data.message || 'Error al cargar los archivos.', 'error');
            }
        } catch (error) {
            console.error('Error de red al cargar archivos:', error);
            showMessage(uploadStatus, 'Error de conexión al servidor al cargar archivos.', 'error');
        }
    }

    // Manejar la subida de archivos
    uploadButton.addEventListener('click', async () => {
        const file = fileInput.files[0];
        if (!file) {
            showMessage(uploadStatus, 'Por favor, selecciona un archivo para subir.', 'error');
            return;
        }

        const formData = new FormData();
        formData.append('file', file);
        // Puedes añadir una descripción si tu backend la espera
        // formData.append('description', 'Descripción opcional del archivo');

        showMessage(uploadStatus, 'Subiendo archivo...', 'success', 0); // Mostrar mensaje de carga indefinidamente

        try {
            const response = await fetch(`${BACKEND_URL}/api/files/upload`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${sessionToken}`
                    // 'Content-Type' no se establece aquí con FormData, el navegador lo hace automáticamente
                },
                body: formData
            });

            const data = await response.json();

            if (response.ok) {
                showMessage(uploadStatus, data.message, 'success');
                fileInput.value = ''; // Limpiar el input de archivo
                loadFiles(); // Recargar la lista de archivos
            } else {
                console.error('Error al subir archivo:', data.message);
                showMessage(uploadStatus, data.message || 'Error al subir el archivo.', 'error');
            }
        } catch (error) {
            console.error('Error de red al subir archivo:', error);
            showMessage(uploadStatus, 'Error de conexión al servidor al subir archivo.', 'error');
        }
    });

    // Delegación de eventos para botones de archivo (ver/editar/eliminar)
    fileList.addEventListener('click', async (e) => {
        const target = e.target;
        const fileId = target.dataset.fileId;
        const action = target.dataset.action;

        if (!fileId || !action) return;

        if (action === 'view') {
            selectedFileId = fileId;
            await showFileModal(fileId);
        } else if (action === 'delete') {
            const confirmed = await showConfirmationModal('¿Estás seguro de que quieres eliminar este archivo?');
            if (confirmed) {
                await deleteFile(fileId, target.closest('li'));
            }
        }
    });

    // Función para mostrar el modal de archivo
    async function showFileModal(fileId) {
        fileModal.classList.remove('hidden');
        fileModalMessageBox.classList.add('hidden'); // Ocultar mensajes previos
        editFileForm.classList.add('hidden'); // Ocultar formulario de edición por defecto

        try {
            const response = await fetch(`${BACKEND_URL}/api/files/${fileId}`, {
                headers: { 'Authorization': `Bearer ${sessionToken}` }
            });
            const data = await response.json();

            if (response.ok) {
                const file = data.file;
                fileModalTitle.textContent = `Detalles de: ${file.nombre_archivo}`;
                editFileNameInput.value = file.nombre_archivo;
                editFileDescriptionInput.value = file.descripcion || '';

                // Mostrar una previsualización simple o un mensaje para tipos no soportados
                fileModalContent.innerHTML = `
                    <p class="font-semibold">Nombre: <span class="font-normal">${file.nombre_archivo}</span></p>
                    <p class="font-semibold">Descripción: <span class="font-normal">${file.descripcion || 'N/A'}</span></p>
                    <p class="font-semibold">Tipo: <span class="font-normal">${file.tipo_mime}</span></p>
                    <p class="font-semibold">Tamaño: <span class="font-normal">${(file.tamano / 1024 / 1024).toFixed(2)} MB</span></p>
                    <p class="font-semibold">Subido: <span class="font-normal">${new Date(file.fecha_subida).toLocaleDateString()}</span></p>
                    <p class="mt-4 text-blue-600 hover:underline">
                        <a href="${file.url}" target="_blank" class="text-blue-600 hover:text-blue-800">Abrir en nueva pestaña</a>
                    </p>
                `;
            } else {
                fileModalTitle.textContent = 'Error al cargar archivo';
                fileModalContent.textContent = data.message || 'No se pudo cargar los detalles del archivo.';
                showMessage(fileModalMessageBox, data.message || 'Error al cargar el archivo.', 'error');
            }
        } catch (error) {
            console.error('Error de red al cargar detalles del archivo:', error);
            fileModalTitle.textContent = 'Error de Conexión';
            fileModalContent.textContent = 'Error de conexión al servidor al cargar los detalles del archivo.';
            showMessage(fileModalMessageBox, 'Error de conexión al servidor.', 'error');
        }
    }

    // Botones del modal de archivo
    viewFileButton.addEventListener('click', () => {
        // La URL ya está en el modalContent, simplemente abrirla
        const fileUrl = fileModalContent.querySelector('a').href;
        window.open(fileUrl, '_blank');
    });

    editMetadataButton.addEventListener('click', () => {
        editFileForm.classList.toggle('hidden');
        fileModalContent.classList.toggle('hidden');
    });

    deleteFileButton.addEventListener('click', async () => {
        const confirmed = await showConfirmationModal('¿Estás seguro de que quieres eliminar este archivo permanentemente?');
        if (confirmed && selectedFileId) {
            await deleteFile(selectedFileId);
            fileModal.classList.add('hidden'); // Cerrar modal después de eliminar
        }
    });

    closeFileModalButton.addEventListener('click', () => {
        fileModal.classList.add('hidden');
        selectedFileId = null;
    });

    // Manejar el envío del formulario de edición de metadatos
    editFileForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!selectedFileId) return;

        const newFileName = editFileNameInput.value;
        const newFileDescription = editFileDescriptionInput.value;

        try {
            const response = await fetch(`${BACKEND_URL}/api/files/${selectedFileId}`, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${sessionToken}`
                },
                body: JSON.stringify({ name: newFileName, description: newFileDescription })
            });

            const data = await response.json();

            if (response.ok) {
                showMessage(fileModalMessageBox, data.message, 'success');
                editFileForm.classList.add('hidden'); // Ocultar formulario
                fileModalContent.classList.remove('hidden'); // Mostrar contenido
                loadFiles(); // Recargar la lista de archivos
                // Actualizar los detalles mostrados en el modal sin recargar completamente
                await showFileModal(selectedFileId);
            } else {
                showMessage(fileModalMessageBox, data.message || 'Error al actualizar metadatos.', 'error');
            }
        } catch (error) {
            console.error('Error de red al actualizar metadatos:', error);
            showMessage(fileModalMessageBox, 'Error de conexión al servidor al actualizar metadatos.', 'error');
        }
    });

    // Función para eliminar archivo
    async function deleteFile(fileId, listItemElement = null) {
        try {
            const response = await fetch(`${BACKEND_URL}/api/files/${fileId}`, {
                method: 'DELETE',
                headers: {
                    'Authorization': `Bearer ${sessionToken}`
                }
            });

            const data = await response.json();
            if (response.ok) {
                if (listItemElement) listItemElement.remove(); // Eliminar de la UI si se proporcionó
                showMessage(uploadStatus, data.message, 'success');
                loadFiles(); // Recargar la lista completa para asegurar consistencia
            } else {
                console.error('Error al eliminar archivo:', data.message);
                showMessage(uploadStatus, data.message || 'Error al eliminar archivo.', 'error');
            }
        } catch (error) {
            console.error('Error de red al eliminar archivo:', error);
            showMessage(uploadStatus, 'Error de conexión al eliminar archivo.', 'error');
        }
    }


    // --- Funciones de Calendario y Eventos ---

    // Función para renderizar el calendario
    function renderCalendar() {
        calendarDays.innerHTML = ''; // Limpiar días anteriores
        const date = new Date(currentYear, currentMonth);
        currentMonthYear.textContent = date.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' });

        const firstDayOfMonth = new Date(currentYear, currentMonth, 1).getDay(); // 0 = Domingo, 1 = Lunes...
        const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
        const daysInPrevMonth = new Date(currentYear, currentMonth, 0).getDate();

        // Rellenar días del mes anterior
        for (let i = firstDayOfMonth; i > 0; i--) {
            const dayElement = document.createElement('div');
            dayElement.className = 'day other-month';
            dayElement.textContent = daysInPrevMonth - i + 1;
            calendarDays.appendChild(dayElement);
        }

        // Rellenar días del mes actual
        for (let i = 1; i <= daysInMonth; i++) {
            const dayElement = document.createElement('div');
            dayElement.className = 'day current-month';
            dayElement.textContent = i;
            dayElement.dataset.fullDate = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}-${String(i).padStart(2, '0')}`;

            const today = new Date();
            if (i === today.getDate() && currentMonth === today.getMonth() && currentYear === today.getFullYear()) {
                dayElement.classList.add('today');
            }

            dayElement.addEventListener('click', () => {
                // Eliminar selección previa
                document.querySelectorAll('.day.selected').forEach(d => d.classList.remove('selected'));
                dayElement.classList.add('selected');
                loadEvents(dayElement.dataset.fullDate);
            });
            calendarDays.appendChild(dayElement);
        }

        // Marcar días con eventos después de cargar todos los eventos
        loadEvents();
    }

    // Funciones para cambiar de mes
    prevMonthButton.addEventListener('click', () => {
        currentMonth--;
        if (currentMonth < 0) {
            currentMonth = 11;
            currentYear--;
        }
        renderCalendar();
    });

    nextMonthButton.addEventListener('click', () => {
        currentMonth++;
        if (currentMonth > 11) {
            currentMonth = 0;
            currentYear++;
        }
        renderCalendar();
    });

    // Función para cargar y mostrar eventos para una fecha específica o todos
    async function loadEvents(date = null) {
        eventList.innerHTML = '<p class="text-gray-500 text-center">Cargando eventos...</p>';
        try {
            const response = await fetch(`${BACKEND_URL}/api/events`, {
                headers: { 'Authorization': `Bearer ${sessionToken}` }
            });
            const data = await response.json();

            if (response.ok) {
                const allEvents = data.events;
                eventList.innerHTML = ''; // Limpiar lista
                
                let eventsToShow = allEvents;
                if (date) {
                    eventsToShow = allEvents.filter(event => event.date === date);
                }

                if (eventsToShow.length > 0) {
                    eventsToShow.forEach(event => {
                        const listItem = document.createElement('li');
                        listItem.className = 'p-3 bg-white rounded-lg shadow-sm flex justify-between items-center';
                        listItem.innerHTML = `
                            <div>
                                <h4 class="font-semibold text-gray-800">${event.title}</h4>
                                <p class="text-sm text-gray-600">${event.date} - ${event.description || 'Sin descripción'}</p>
                            </div>
                            <div class="space-x-2">
                                <button data-event-id="${event.id}" data-action="edit" class="text-yellow-600 hover:text-yellow-800 text-sm font-medium">Editar</button>
                                <button data-event-id="${event.id}" data-action="delete" class="text-red-600 hover:text-red-800 text-sm font-medium">Eliminar</button>
                            </div>
                        `;
                        eventList.appendChild(listItem);
                    });
                } else {
                    eventList.innerHTML = '<p class="text-gray-500 text-center">No hay eventos para este día.</p>';
                }

                // Marcar días con eventos en el calendario
                document.querySelectorAll('.day.current-month').forEach(dayElement => {
                    dayElement.classList.remove('has-event'); // Limpiar marcas previas
                    const dayDate = dayElement.dataset.fullDate;
                    if (allEvents.some(event => event.date === dayDate)) {
                        dayElement.classList.add('has-event');
                    }
                });


            } else {
                console.error('Error al cargar eventos:', data.message);
                eventList.innerHTML = `<p class="text-red-500 text-center">${data.message || 'Error al cargar eventos.'}</p>`;
            }
        } catch (error) {
            console.error('Error de red al cargar eventos:', error);
            eventList.innerHTML = '<p class="text-red-500 text-center">Error de conexión al servidor al cargar eventos.</p>';
        }
    }

    // Delegación de eventos para botones de evento (editar/eliminar)
    eventList.addEventListener('click', async (e) => {
        const target = e.target;
        const eventId = target.dataset.eventId;
        const action = target.dataset.action;

        if (!eventId || !action) return;

        if (action === 'edit') {
            selectedEventId = eventId;
            await showEventModal(eventId);
        } else if (action === 'delete') {
            const confirmed = await showConfirmationModal('¿Estás seguro de que quieres eliminar este evento?');
            if (confirmed) {
                await deleteEvent(eventId, target.closest('li'));
            }
        }
    });

    // Abrir modal de añadir evento
    addEventButton.addEventListener('click', () => {
        selectedEventId = null; // Reiniciar para añadir nuevo evento
        eventModalTitle.textContent = 'Añadir Nuevo Evento';
        eventForm.reset();
        eventModalMessageBox.classList.add('hidden');
        eventModal.classList.remove('hidden');
        // Pre-rellenar la fecha si hay un día seleccionado en el calendario
        const selectedDay = document.querySelector('.day.selected');
        if (selectedDay && selectedDay.dataset.fullDate) {
            eventDateInput.value = selectedDay.dataset.fullDate;
        } else {
            // Si no hay día seleccionado, pre-rellenar con la fecha actual del calendario
            const today = new Date(currentYear, currentMonth, new Date().getDate());
            const formattedDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
            eventDateInput.value = formattedDate;
        }
    });

    // Función para mostrar/pre-rellenar el modal de evento (para editar)
    async function showEventModal(eventId) {
        eventModalTitle.textContent = 'Editar Evento';
        eventModalMessageBox.classList.add('hidden');
        eventForm.reset(); // Limpiar formulario

        try {
            const response = await fetch(`${BACKEND_URL}/api/events`, {
                headers: { 'Authorization': `Bearer ${sessionToken}` }
            });
            const data = await response.json();

            if (response.ok) {
                const eventToEdit = data.events.find(e => e.id === eventId);
                if (eventToEdit) {
                    eventTitleInput.value = eventToEdit.title;
                    eventDateInput.value = eventToEdit.date;
                    eventDescriptionInput.value = eventToEdit.description || '';
                    eventModal.classList.remove('hidden');
                } else {
                    showMessage(messageBox, 'Evento no encontrado para editar.', 'error');
                }
            } else {
                showMessage(messageBox, data.message || 'Error al cargar eventos para editar.', 'error');
            }
        } catch (error) {
            console.error('Error de red al cargar evento para editar:', error);
            showMessage(messageBox, 'Error de conexión al servidor al cargar evento para editar.', 'error');
        }
    }

    // Cerrar modal de evento
    cancelEventButton.addEventListener('click', () => {
        eventModal.classList.add('hidden');
        selectedEventId = null;
    });

    // Manejar el envío del formulario de evento (añadir/editar)
    eventForm.addEventListener('submit', async (e) => {
        e.preventDefault();

        const title = eventTitleInput.value;
        const date = eventDateInput.value;
        const description = eventDescriptionInput.value;

        const method = selectedEventId ? 'PUT' : 'POST';
        const url = selectedEventId ? `${BACKEND_URL}/api/events/${selectedEventId}` : `${BACKEND_URL}/api/events`;

        try {
            const response = await fetch(url, {
                method: method,
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${sessionToken}`
                },
                body: JSON.stringify({ title, date, description })
            });

            const data = await response.json();

            if (response.ok) {
                showMessage(eventModalMessageBox, data.message, 'success');
                eventModal.classList.add('hidden');
                selectedEventId = null; // Resetear
                loadEvents(); // Recargar eventos para el calendario
            } else {
                console.error('Error al guardar evento:', data.message);
                showMessage(eventModalMessageBox, data.message || 'Error al guardar el evento.', 'error');
            }
        } catch (error) {
            console.error('Error de red al guardar evento:', error);
            showMessage(eventModalMessageBox, 'Error de conexión al servidor al guardar evento.', 'error');
        }
    });

    // Función para eliminar evento
    async function deleteEvent(eventId, listItemElement) {
        try {
            const response = await fetch(`${BACKEND_URL}/api/events/${eventId}`, {
                method: 'DELETE',
                headers: {
                    'Authorization': `Bearer ${sessionToken}`
                }
            });

            const data = await response.json();
            if (response.ok) {
                if (listItemElement) listItemElement.remove(); // Eliminar de la UI
                showMessage(messageBox, data.message, 'success');
                loadEvents(); // Recargar eventos para el calendario
            } else {
                console.error('Error al eliminar evento:', data.message);
                showMessage(messageBox, data.message || 'Error al eliminar evento.', 'error');
            }
        } catch (error) {
            console.error('Error de red al eliminar evento:', error);
            showMessage(messageBox, 'Error de conexión al eliminar evento.', 'error');
        }
    }

    // Inicializar el calendario al cargar la página
    renderCalendar();
});
