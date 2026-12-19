/** Story clips (Veo, edited in design/source-art/stories), keyed by the lesson content's `video` id. */
import type { z } from 'zod';

import type { VideoId } from '../content/schema';

export const VIDEOS: Record<z.infer<typeof VideoId>, number> = {
  inflationSamosa: require('../../assets/videos/inflation_samosa.mp4'),
  compoundingSnowball: require('../../assets/videos/compounding_snowball.mp4'),
};
