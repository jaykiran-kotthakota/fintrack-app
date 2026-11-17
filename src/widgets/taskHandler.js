// Headless widget task: draws from cache. OPEN_APP / OPEN_URI clicks are handled natively by the library.
import { renderFor } from './render';

export async function widgetTaskHandler({ widgetInfo, widgetAction, renderWidget }) {
  try {
    if (widgetAction === 'WIDGET_ADDED' || widgetAction === 'WIDGET_UPDATE' || widgetAction === 'WIDGET_RESIZED') {
      const rep = await renderFor(widgetInfo.widgetName);
      if (rep) renderWidget(rep);
    }
  } catch (e) {
    console.log('widgetTaskHandler failed', e?.message);
  }
}
