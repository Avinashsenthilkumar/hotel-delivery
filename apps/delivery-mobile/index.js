import { registerRootComponent } from "expo";
import "./src/locationTask"; // must be registered at module load, before the app renders
import App from "./App";

registerRootComponent(App);
