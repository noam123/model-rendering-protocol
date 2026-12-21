import type { PublicationOutbox, SceneFragmentDeliveryReceipt } from "@mrp/producer-sdk";
import type { ToolHandlers } from "../types/tool-handler-types.js";

/** Replays durable pending publications through the relay's normal fragment handler. */
export class PendingPublicationProcessor {
  constructor(
    private readonly publicationOutbox: PublicationOutbox,
    private readonly handlers: ToolHandlers,
  ) {}

  /** Processes every pending fragment without allowing one failure to block relay startup. */
  async drain(): Promise<void> {
    const pendingPublications = await this.publicationOutbox.list();
    for (const pendingPublication of pendingPublications) {
      try {
        await this.handlers.mrpUpsertSceneFragment(pendingPublication.input);
        await this.publicationOutbox.removeDelivered(pendingPublication);
      } catch (error) {
        console.error(
          `Failed to recover pending MRP publication '${pendingPublication.input.scene.appId}/` +
            `${pendingPublication.input.scene.sceneId}/${pendingPublication.input.fragment.fragmentId}'.`,
          error,
        );
      }
    }
  }

  /** Processes only the requested fragment's current pending publication. */
  async refresh(appId: string, sceneId: string, fragmentId: string): Promise<SceneFragmentDeliveryReceipt | undefined> {
    const pendingPublication = await this.publicationOutbox.get(appId, sceneId, fragmentId);
    if (!pendingPublication) {
      return undefined;
    }
    const receipt = await this.handlers.mrpUpsertSceneFragment(pendingPublication.input);
    await this.publicationOutbox.removeDelivered(pendingPublication);
    return receipt;
  }
}
