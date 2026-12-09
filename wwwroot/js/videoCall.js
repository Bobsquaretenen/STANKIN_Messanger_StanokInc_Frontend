export class VideoCallManager {
    constructor() {
        this.localStream = null;
        this.screenStream = null;
        this.isMicOn = false;
        this.isCamOn = false;
        
        this.localVideo = document.getElementById('localVideo');
        this.localPlaceholder = document.getElementById('localPlaceholder');
        this.micBtn = document.getElementById('toggleMicBtn');
        this.camBtn = document.getElementById('toggleCamBtn');
        this.shareBtn = document.getElementById('shareScreenBtn');
        this.endBtn = document.getElementById('endCallBtn');
        this.micMutedIcon = document.getElementById('localMicMutedIcon');

        this.screenShareOverlay = document.getElementById('screenShareOverlay');
        this.screenShareVideo = document.getElementById('screenShareVideo');
        this.shareBanner = document.getElementById('shareBanner');
        this.closeShareBannerBtn = document.getElementById('closeShareBannerBtn');

        this.bindEvents();
        this.updateUI(); 
    }

    bindEvents() {
        if (!this.endBtn) return;
        this.endBtn.addEventListener('click', () => this.endCall());
        this.micBtn.addEventListener('click', () => this.toggleMic());
        this.camBtn.addEventListener('click', () => this.toggleCamera());
        this.shareBtn.addEventListener('click', () => this.toggleScreenShare());
        
        if (this.closeShareBannerBtn) {
            this.closeShareBannerBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                this.shareBanner.classList.add('hidden');
            });
        }
    }

    async startCall() {
        try {
            this.localStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
            
            this.localStream.getVideoTracks()[0].enabled = false;
            this.localStream.getAudioTracks()[0].enabled = false;
            this.isMicOn = false;
            this.isCamOn = false;

            this.localVideo.srcObject = this.localStream;
            this.updateUI();
        } catch (err) {
            console.error('Ошибка доступа к камере:', err);
            alert('Не удалось получить доступ к камере или микрофону.');
        }
    }

    endCall() {
        if (this.localStream) this.localStream.getTracks().forEach(t => t.stop());
        if (this.screenStream) this.screenStream.getTracks().forEach(t => t.stop());
        
        const urlParams = new URLSearchParams(window.location.search);
        const chatId = urlParams.get('chatId');
        const user = JSON.parse(localStorage.getItem('currentUser') || 'null');
        
        if (chatId) localStorage.removeItem(`call_active_${chatId}`);
        
        window.close();
        setTimeout(() => {
            window.location.href = (user && user.role === 'teacher') ? 'chatT.html' : 'chatS.html';
        }, 100);
    }

    toggleMic() {
        if (!this.localStream) return;
        const track = this.localStream.getAudioTracks()[0];
        if (track) {
            track.enabled = !track.enabled;
            this.isMicOn = track.enabled;
            this.updateUI();
        }
    }

    toggleCamera() {
        if (!this.localStream) return;
        const track = this.localStream.getVideoTracks()[0];
        if (track) {
            track.enabled = !track.enabled;
            this.isCamOn = track.enabled;
            this.updateUI();
        }
    }

    async toggleScreenShare() {
        if (!this.localStream) return;
        
        if (this.screenStream) {
            this.screenStream.getTracks().forEach(t => t.stop());
            this.screenStream = null;
            
            this.screenShareOverlay.classList.add('hidden');
            this.screenShareOverlay.classList.remove('flex');
            this.screenShareVideo.srcObject = null;
            
            this.updateUI();
            return;
        }

        try {
            this.screenStream = await navigator.mediaDevices.getDisplayMedia({ video: true });
            
            this.screenShareVideo.srcObject = this.screenStream;
            this.screenShareOverlay.classList.remove('hidden');
            this.screenShareOverlay.classList.add('flex');
            
            this.shareBanner.classList.remove('hidden');
            
            this.screenStream.getVideoTracks()[0].onended = () => {
                this.screenStream = null;
                this.screenShareOverlay.classList.add('hidden');
                this.screenShareOverlay.classList.remove('flex');
                this.screenShareVideo.srcObject = null;
                this.updateUI();
            };
            
            this.updateUI();
        } catch (err) {
            console.log('Демонстрация экрана отменена', err);
        }
    }

    updateUI() {
        if (this.isMicOn) {
            this.micBtn.innerHTML = '<i class="ph ph-microphone text-2xl text-white"></i>';
            this.micBtn.style.backgroundColor = '#4a5a90';
            this.micMutedIcon.classList.add('hidden');
        } else {
            this.micBtn.innerHTML = '<i class="ph ph-microphone-slash text-2xl text-red-400"></i>';
            this.micBtn.style.backgroundColor = '#374151';
            this.micMutedIcon.classList.remove('hidden');
        }
            
        if (this.isCamOn) {
            this.camBtn.innerHTML = '<i class="ph ph-video-camera text-2xl text-white"></i>';
            this.camBtn.style.backgroundColor = '#4a5a90';
            this.localVideo.classList.remove('hidden');
            this.localPlaceholder.classList.add('hidden');
        } else {
            this.camBtn.innerHTML = '<i class="ph ph-video-camera-slash text-2xl text-red-400"></i>';
            this.camBtn.style.backgroundColor = '#374151';
            this.localVideo.classList.add('hidden');
            this.localPlaceholder.classList.remove('hidden');
        }

        if (this.screenStream) {
            this.shareBtn.style.backgroundColor = '#3b82f6';
            this.shareBtn.innerHTML = '<i class="ph ph-stop-circle text-2xl text-white"></i>';
        } else {
            this.shareBtn.style.backgroundColor = '#374151';
            this.shareBtn.innerHTML = '<i class="ph ph-monitor text-2xl text-white"></i>';
        }
    }
}