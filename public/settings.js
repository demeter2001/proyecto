// settings.js (Frontend)

// URL base de tu backend. Es relativa porque el backend sirve el frontend.
const BACKEND_URL = ''; // Vacío para rutas relativas al mismo origen

document.addEventListener('DOMContentLoaded', () => {
    const profileForm = document.getElementById('profileForm');
    const usernameInput = document.getElementById('username');
    const emailInput = document.getElementById('email');
    const messageBox = document.getElementById('messageBox');
    const loadingMessage = document.getElementById('loadingMessage');
    const errorMessage = document.getElementById('errorMessage');
    const logoutButton = document.getElementById('logoutButton');

    const changePasswordForm = document.getElementById('changePasswordForm');
    const currentPasswordInput = document.getElementById('currentPassword');
    const newPasswordInput = document.getElementById('newPassword');
    const confirmNewPasswordInput = document.getElementById('confirmNewPassword');
    const passwordResetMessageBox = document.getElementById('passwordResetMessage'); // Usado para mensajes de cambio de contraseña

    // Función para mostrar mensajes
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

    // --- Gestión de Autenticación Local ---
    let sessionToken = localStorage.getItem('sessionToken');
    let currentUsername = localStorage.getItem('username'); // Podrías almacenar más datos si es necesario

    // Verificar si hay un token de sesión. Si no, redirigir al login.
    if (!sessionToken) {
        window.location.href = 'login.html';
        return; // Detener la ejecución del script si no hay sesión
    } else {
        fetchUserProfile(); // Cargar el perfil del usuario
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

    // --- Funciones de Perfil de Usuario ---

    // Función para obtener y mostrar el perfil del usuario desde el backend
    async function fetchUserProfile() {
        loadingMessage.classList.remove('hidden');
        profileForm.classList.add('hidden'); // Ocultar hasta que se cargue

        try {
            const response = await fetch(`${BACKEND_URL}/api/auth/profile`, {
                method: 'GET',
                headers: {
                    'Authorization': `Bearer ${sessionToken}`
                }
            });

            const data = await response.json();

            if (response.ok) {
                usernameInput.value = data.profile.nombre_usuario || '';
                emailInput.value = data.profile.email || '';
                profileForm.classList.remove('hidden'); // Mostrar el formulario
                loadingMessage.classList.add('hidden'); // Ocultar mensaje de carga
                errorMessage.classList.add('hidden'); // Ocultar mensaje de error
            } else {
                console.error('Error al cargar perfil del backend:', data.message);
                showMessage(errorMessage, data.message || 'Error al cargar el perfil.', 'error');
                loadingMessage.classList.add('hidden');
            }
        } catch (error) {
            console.error('Error de red al obtener perfil:', error);
            showMessage(errorMessage, 'Error de conexión al servidor al cargar el perfil.', 'error');
            loadingMessage.classList.add('hidden');
        }
    }

    // Manejar el envío del formulario de actualización de perfil
    profileForm.addEventListener('submit', async (e) => {
        e.preventDefault();

        const newUsername = usernameInput.value;
        const newEmail = emailInput.value;

        // Validar si hay cambios (puedes añadir una comprobación más robusta aquí)
        // Por simplicidad, si los valores no han cambiado, lo consideramos un éxito.
        // Aquí no podemos comparar con un 'currentUser.displayName' o 'currentUser.email' de Firebase
        // ya que no estamos usando Firebase. Podrías guardar el perfil original al cargarlo.
        // Por ahora, enviaremos los datos y dejaremos que el backend maneje si hay cambios.

        try {
            const response = await fetch(`${BACKEND_URL}/api/auth/profile`, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${sessionToken}`
                },
                body: JSON.stringify({ username: newUsername, email: newEmail })
            });

            const data = await response.json();

            if (response.ok) {
                showMessage(messageBox, data.message || 'Perfil actualizado exitosamente.', 'success');
                // Actualizar el nombre de usuario almacenado localmente si ha cambiado
                if (currentUsername !== newUsername) {
                    localStorage.setItem('username', newUsername);
                }
                // Recargar el perfil para asegurar que los inputs muestren los últimos datos
                fetchUserProfile();
            } else {
                console.error('Error del backend al actualizar perfil:', data.message);
                showMessage(messageBox, data.message || 'Error al actualizar el perfil en el servidor.', 'error');
            }
        } catch (error) {
            console.error('Error de red al actualizar perfil:', error);
            showMessage(messageBox, 'Error de conexión al servidor al actualizar perfil.', 'error');
        }
    });

    // --- Funciones de Cambio de Contraseña (Local) ---
    changePasswordForm.addEventListener('submit', async (e) => {
        e.preventDefault();

        const currentPassword = currentPasswordInput.value;
        const newPassword = newPasswordInput.value;
        const confirmNewPassword = confirmNewPasswordInput.value;

        if (newPassword !== confirmNewPassword) {
            showMessage(passwordResetMessageBox, 'La nueva contraseña y la confirmación no coinciden.', 'error');
            return;
        }

        if (currentPassword === newPassword) {
            showMessage(passwordResetMessageBox, 'La nueva contraseña no puede ser igual a la actual.', 'error');
            return;
        }

        try {
            const response = await fetch(`${BACKEND_URL}/api/auth/change-password`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${sessionToken}`
                },
                body: JSON.stringify({ currentPassword, newPassword })
            });

            const data = await response.json();

            if (response.ok) {
                showMessage(passwordResetMessageBox, data.message || 'Contraseña actualizada exitosamente.', 'success');
                changePasswordForm.reset(); // Limpiar el formulario
            } else {
                console.error('Error al cambiar contraseña:', data.message);
                showMessage(passwordResetMessageBox, data.message || 'Error al cambiar la contraseña.', 'error');
            }
        } catch (error) {
            console.error('Error de red al cambiar contraseña:', error);
            showMessage(passwordResetMessageBox, 'Error de conexión al servidor al cambiar contraseña.', 'error');
        }
    });
});
