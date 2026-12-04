import { domMax } from "motion/react";

/**
 * The motion features the admin uses: animation, exit and layout (rows closing a gap). This module
 * is only ever imported dynamically by `AdminMotion`, so it is its own chunk, loaded in the admin
 * after the page is up and never part of a public page.
 */
export default domMax;
