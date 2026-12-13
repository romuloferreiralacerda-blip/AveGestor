import { doc, onSnapshot } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js";
import { db } from "./firebase.js";
import { onUserChanged } from "./auth.js";

const CACHE_TTL_MS = 5 * 60 * 1000;

export class DynamicPermissionManager {
  constructor(db) {
    this.db = db;
    this.unsubscribers = [];
    this.listeners = new Set();
    this.state = { uid: null, criadouroId: null, association: null, profile: null, criadouro: null };
  }

  onChange(callback) {
    this.listeners.add(callback);
    callback(this.state);
    return () => this.listeners.delete(callback);
  }

  emit() {
    for (const callback of this.listeners) callback(this.state);
  }

  cacheKey() {
    return `avegestor_permissions:${this.state.uid}:${this.state.criadouroId}`;
  }

  readCache() {
    try {
      const cached = JSON.parse(localStorage.getItem(this.cacheKey()));
      if (cached && Date.now() - cached.savedAt < CACHE_TTL_MS) return cached.profile;
    } catch (_) {}
    return null;
  }

  writeCache(profile) {
    try {
      localStorage.setItem(this.cacheKey(), JSON.stringify({ savedAt: Date.now(), profile }));
    } catch (_) {}
  }

  clearCache() {
    try {
      localStorage.removeItem(this.cacheKey());
    } catch (_) {}
  }

  initForUser(uid, criadouroId) {
    this.stop();
    this.profileUnsubscribe = null;
    this.state = { uid, criadouroId, association: null, profile: null, criadouro: null };

    const cachedProfile = this.readCache();
    if (cachedProfile) {
      this.state.profile = cachedProfile;
      this.emit();
    }

    const associationRef = doc(this.db, "associacoes_usuarios", `${uid}_${criadouroId}`);
    this.unsubscribers.push(onSnapshot(associationRef, (associationSnap) => {
      this.state.association = associationSnap.exists() ? associationSnap.data() : null;
      if (this.profileUnsubscribe) this.profileUnsubscribe();
      this.profileUnsubscribe = null;

      if (!this.state.association || this.state.association.ativo !== true) {
        this.state.profile = null;
        this.emit();
        this.clearCache();
        return;
      }

      const profileRef = doc(this.db, "niveis_acesso", this.state.association.perfilId);
      this.profileUnsubscribe = onSnapshot(profileRef, (profileSnap) => {
        this.state.profile = profileSnap.exists() ? profileSnap.data() : null;
        if (this.state.profile?.ativo) this.writeCache(this.state.profile);
        if (!this.state.profile?.ativo) this.clearCache();
        this.emit();
      }, () => {
        this.state.profile = this.readCache();
        this.emit();
      });
    }, () => {
      this.state.profile = this.readCache();
      this.emit();
    }));

    const criadouroRef = doc(this.db, "criadouros", criadouroId);
    this.unsubscribers.push(onSnapshot(criadouroRef, (snap) => {
      this.state.criadouro = snap.exists() ? snap.data() : null;
      this.emit();
    }));
  }

  can(permission) {
    if (!this.state.association?.ativo || !this.state.profile?.ativo) return false;
    if (this.state.criadouro?.ativo !== true || this.state.criadouro?.bloqueado === true) return false;
    return this.state.profile.permissoes?.[permission] === true;
  }

  stop() {
    for (const unsubscribe of this.unsubscribers) unsubscribe();
    if (this.profileUnsubscribe) this.profileUnsubscribe();
    this.profileUnsubscribe = null;
    this.unsubscribers = [];
  }
}

export const permissionManager = new DynamicPermissionManager(db);

export function setCurrentCriadouro(criadouroId) {
  localStorage.setItem("avegestor_criadouro", criadouroId);
}

export function getCurrentCriadouro() {
  return localStorage.getItem("avegestor_criadouro") || "";
}

onUserChanged((user) => {
  if (!user) {
    permissionManager.stop();
  }
});
