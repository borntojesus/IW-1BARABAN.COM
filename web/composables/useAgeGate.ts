import { ref } from "vue";

const verified = ref(false);
// "No, I am under 18" on the chat gate. Kept for the browser session only.
const declined = ref(false);
const initialized = ref(false);

export function useAgeGate() {
  const init = () => {
    if (typeof window === "undefined" || initialized.value) return;
    verified.value = localStorage.getItem("1b-age-verified") === "1";
    declined.value = sessionStorage.getItem("1b-age-declined") === "1";
    initialized.value = true;
  };

  const confirm = () => {
    verified.value = true;
    declined.value = false;
    if (typeof window !== "undefined") {
      localStorage.setItem("1b-age-verified", "1");
      sessionStorage.removeItem("1b-age-declined");
    }
  };

  const decline = () => {
    declined.value = true;
    if (typeof window !== "undefined") {
      sessionStorage.setItem("1b-age-declined", "1");
    }
  };

  return { verified, declined, init, confirm, decline };
}
