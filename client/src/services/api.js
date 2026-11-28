const API_URL = 'http://localhost:3000/api';

export async function checkBackend() {
    try {
        const response = await fetch(`${API_URL}/health`);

        if (!response.ok) {
            throw new Error('Backend request failed');
        }

        return await response.json();
    } catch (error) {
        console.error('Backend connection error:', error);
        throw error;
    }
}