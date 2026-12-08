import { AxiosError } from "axios";

export function errAsError(err: unknown, defaultMsg:string = "Unexpected Error encountered"){
  return err instanceof Error ? err : new Error(defaultMsg)
}//instantiateAsError

export function translateErrMsg(err: Error){
  return err instanceof AxiosError ? err.response?.data.error : err.message;
}//translateErrMsg
