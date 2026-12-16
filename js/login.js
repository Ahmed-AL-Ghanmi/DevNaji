import { observeAuth, loginAdmin } from './api-client.js';

document.addEventListener('DOMContentLoaded', () => {
    const loginForm = document.getElementById('standaloneLoginForm');
    const loginError = document.getElementById('loginError');
    const loginBtn = document.getElementById('loginBtn');

    // Redirect if already authenticated via Firebase Auth
    observeAuth((isAuthenticated) => {
        if (isAuthenticated) {
            window.location.href = 'admin.html';
        }
    });

    if (loginForm) {
        loginForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const email = document.getElementById('adminEmail').value;
            const password = document.getElementById('adminPassword').value;
            
            // UI Loading state
            const originalBtnText = loginBtn.innerHTML;
            loginBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> جاري التحقق...';
            loginBtn.disabled = true;
            loginError.style.display = 'none';

            try {
                const user = await loginAdmin(email, password);
                if (user && user.mustResetPassword) {
                    const newPass = prompt('يرجى تعيين كلمة مرور جديدة (10 أحرف على الأقل) لإكمال الدخول الأول:');
                    if (!newPass || newPass.length < 10) {
                        throw new Error('يجب إدخال كلمة مرور جديدة لا تقل عن 10 أحرف.');
                    }
                    const { resetPassword } = await import('./api-client.js');
                    await resetPassword(password, newPass);
                }
                window.location.href = 'admin.html';
            } catch (error) {
                loginError.textContent = error.message;
                loginError.style.display = 'block';
                
                // Reset button
                loginBtn.innerHTML = originalBtnText;
                loginBtn.disabled = false;
            }
        });
    }
});
