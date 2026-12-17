import {inspectFiles} from './import.mjs';
self.onmessage=async({data})=>{const result=await inspectFiles(data.files,data.delimiter);self.postMessage(result);};
