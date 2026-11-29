// The sample pictures the docs demos use. Each is an import, one module per
// picture, so a single file build inlines each picture once however many
// demos and examples use it. Any picture URL works in their place.
// cc0 photos: examples/samples/CREDITS.md. The yard still: the yard explorer's.
import cat from '../../examples/samples/cat.jpg'
import dog from '../../examples/samples/dog.jpg'
import yard from '../explorers/yard/yard.jpg'

export const CAT: string = cat
export const DOG: string = dog
export const YARD_STILL: string = yard
