import { reactive } from 'vue';

export const toast = reactive({ visible: false, message: '' });
let timer;

export function notify(message) {
  toast.message = message;
  toast.visible = true;
  clearTimeout(timer);
  timer = setTimeout(() => { toast.visible = false; }, 3500);
}
