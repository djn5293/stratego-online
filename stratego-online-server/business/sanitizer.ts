
export default function sanitizeString(str: string){
  return encodeURI(str
    .trim() //remove white space at the start and the end
    // .replace(/&/g, "&amp;") //replace & with unicode version
    // .replace(/</g, "&lt;") //replace < with unicode version
    // .replace(/>/g, "&gt;") //replace > with unicode version
    // .replace(/"/g, "&quot;") //replace " with unicode version
    // .replace(/'/g, "&#039;"); //replace ' with unicode version
    // .replace('/[^\w\s]/g, ', '');
    )
}//sanitizeString
